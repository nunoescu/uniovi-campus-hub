(function(root){
  'use strict';

  function round2(num){
    if(typeof num!=='number'||!Number.isFinite(num))return 0;
    return Math.round((num+Number.EPSILON)*100)/100;
  }

  function parseGrade(val){
    if(val===null||val===undefined||val==='')return null;
    const num=parseFloat(String(val).replace(',','.'));
    if(!Number.isFinite(num))return null;
    return Math.min(10,Math.max(0,round2(num)));
  }

  function academicLabel(score){
    if(score===null||score===undefined||!Number.isFinite(score))return 'Sin calificar';
    const s=round2(score);
    if(s<5.0)return 'Suspenso';
    if(s<7.0)return 'Aprobado';
    if(s<9.0)return 'Notable';
    if(s<10.0)return 'Sobresaliente';
    return 'Matrícula de Honor';
  }

  function gradeColor(score){
    if(score===null||score===undefined||!Number.isFinite(score))return 'neutral';
    const s=round2(score);
    if(s<5.0)return 'red';
    if(s<7.0)return 'green';
    if(s<9.0)return 'blue';
    return 'purple';
  }

  function calculateGrade(components,options){
    const opts=options||{};
    const passThreshold=opts.passThreshold??5.0;
    const items=Array.isArray(components)?components:[];

    let totalWeight=0;
    let gradedWeight=0;
    let currentWeightedScore=0;
    let failedMinRequirement=false;
    let minRequirementNotice='';

    for(const item of items){
      const weight=typeof item.weight==='number'&&Number.isFinite(item.weight)?item.weight:0;
      totalWeight+=weight;
      const score=parseGrade(item.score);

      if(score!==null){
        gradedWeight+=weight;
        currentWeightedScore+=score*(weight/100);

        if(typeof item.minScore==='number'&&item.minScore>0&&score<item.minScore){
          failedMinRequirement=true;
          if(!minRequirementNotice){
            minRequirementNotice='La parte «'+(item.name||'Examen')+'» requiere una nota mínima de '+item.minScore+' (obtenida: '+score+').';
          }
        }
      }
    }

    totalWeight=round2(totalWeight);
    gradedWeight=round2(gradedWeight);
    currentWeightedScore=round2(currentWeightedScore);

    const isComplete=items.length>0&&items.every(i=>{
      const w=typeof i.weight==='number'?i.weight:0;
      return w===0||parseGrade(i.score)!==null;
    });

    const normalizedScore=gradedWeight>0?round2((currentWeightedScore/gradedWeight)*100):0;
    const finalGrade=currentWeightedScore;
    const passed=round2(finalGrade)>=passThreshold&&!failedMinRequirement;

    return {
      totalWeight,
      gradedWeight,
      currentWeightedScore,
      normalizedScore,
      isComplete,
      finalGrade,
      passed,
      failedMinRequirement,
      minRequirementNotice,
      label:academicLabel(isComplete?finalGrade:normalizedScore),
      color:gradeColor(isComplete?finalGrade:normalizedScore)
    };
  }

  function requiredGrade(targetTotal,components,targetComponentId){
    const items=Array.isArray(components)?components:[];
    const targetItem=items.find(i=>i.id===targetComponentId)||items.find(i=>(i.weight||0)>0&&parseGrade(i.score)===null);
    if(!targetItem||!targetItem.weight||targetItem.weight<=0)return null;

    let othersWeightSum=0;
    for(const item of items){
      if(item===targetItem)continue;
      const score=parseGrade(item.score);
      if(score!==null){
        const w=item.weight||0;
        othersWeightSum+=score*(w/100);
      }
    }

    const neededPoints=targetTotal-othersWeightSum;
    const neededGrade=neededPoints/(targetItem.weight/100);

    if(neededGrade<=0)return 0;
    if(neededGrade>10.0001)return null;
    return round2(neededGrade);
  }

  function cleanEvaluations(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
    const clean={};
    for(const [subjectCode,val] of Object.entries(raw)){
      if(!/^(\d{2}|R[1-9])$/.test(subjectCode)||subjectCode==='06'||!val||typeof val!=='object')continue;
      const mode=val.mode==='extra'?'extra':'ordinaria';
      const components=Array.isArray(val.components)?val.components.filter(c=>c&&typeof c==='object').map(c=>({
        id:String(c.id||'').slice(0,40),
        name:String(c.name||'').slice(0,100),
        weight:Math.min(100,Math.max(0,round2(Number(c.weight)||0))),
        score:parseGrade(c.score),
        minScore:typeof c.minScore==='number'?round2(c.minScore):undefined
      })):[];
      const entry={
        mode,
        components,
        updatedAt:Number.isFinite(val.updatedAt)?val.updatedAt:Date.now()
      };
      if(typeof val.completed==='boolean')entry.completed=val.completed;
      const ov=parseGrade(val.finalGradeOverride);
      if(ov!==null)entry.finalGradeOverride=ov;
      clean[subjectCode]=entry;
    }
    return clean;
  }

  function computeAcademicSummary(subjects,recognition,evaluations,degreeTotalCredits){
    const evals=evaluations&&typeof evaluations==='object'?evaluations:{};
    const subList=Array.isArray(subjects)?subjects:[];
    const recList=Array.isArray(recognition)?recognition:[];
    const totalDegreeCredits=Number.isFinite(degreeTotalCredits)&&degreeTotalCredits>0?degreeTotalCredits:240;

    let recognizedCredits=0;
    let passedCurrentCredits=0;
    let activeEnrolledCredits=0;
    let passedWeightedSum=0;
    let passedGradedCredits=0;
    let passedSimpleSum=0;
    let passedGradedCount=0;
    let passedSubjectsCount=0;

    let courseWeightedSum=0;
    let courseGradedCredits=0;
    let courseSimpleSum=0;
    let completedCurrentGradedCount=0;
    let gradedCurrentCount=0;

    for(let idx=0;idx<recList.length;idx++){
      const r=recList[idx];
      const code=r.code||('R'+(idx+1));
      const credits=Number(r.credits)||6;
      const saved=evals[code];
      const isCompleted=saved&&typeof saved.completed==='boolean'?saved.completed:true;
      const override=parseGrade(saved?.finalGradeOverride);
      let grade=override;
      if(grade===null){
        if(saved&&Array.isArray(saved.components)&&saved.components.length>0){
          const cRes=calculateGrade(saved.components);
          if(cRes.gradedWeight>0)grade=cRes.finalGrade;
        }
        if(grade===null)grade=parseGrade(r.defaultGrade);
      }

      if(isCompleted){
        recognizedCredits+=credits;
        passedSubjectsCount++;
        if(grade!==null){
          passedWeightedSum+=grade*credits;
          passedGradedCredits+=credits;
          passedSimpleSum+=grade;
          passedGradedCount++;
        }
      }
    }

    for(const s of subList){
      const credits=Number(s.credits)||6;
      const saved=evals[s.code];
      const calc=saved&&Array.isArray(saved.components)&&saved.components.length>0
        ?calculateGrade(saved.components)
        :{gradedWeight:0,finalGrade:0,isComplete:false,passed:false};
      const override=parseGrade(saved?.finalGradeOverride);
      const effectiveGrade=override!==null?override:(calc.gradedWeight>0?calc.finalGrade:null);
      const isCompleted=Boolean(saved&&saved.completed===true);

      if(effectiveGrade!==null){
        gradedCurrentCount++;
      }

      if(isCompleted){
        passedCurrentCredits+=credits;
        passedSubjectsCount++;
        if(effectiveGrade!==null){
          passedWeightedSum+=effectiveGrade*credits;
          passedGradedCredits+=credits;
          passedSimpleSum+=effectiveGrade;
          passedGradedCount++;
          courseWeightedSum+=effectiveGrade*credits;
          courseGradedCredits+=credits;
          courseSimpleSum+=effectiveGrade;
          completedCurrentGradedCount++;
        }
      }else{
        activeEnrolledCredits+=credits;
      }
    }

    const passedCredits=round2(recognizedCredits+passedCurrentCredits);
    const remainingCredits=Math.max(0,round2(totalDegreeCredits-passedCredits));
    const degreePercentage=round2((passedCredits/totalDegreeCredits)*100);
    const projectedCredits=Math.min(totalDegreeCredits,round2(passedCredits+activeEnrolledCredits));
    const projectedPercentage=round2((projectedCredits/totalDegreeCredits)*100);

    const weightedAverage=passedGradedCredits>0?round2(passedWeightedSum/passedGradedCredits):null;
    const simpleAverage=passedGradedCount>0?round2(passedSimpleSum/passedGradedCount):null;
    const courseWeightedAverage=courseGradedCredits>0?round2(courseWeightedSum/courseGradedCredits):null;
    const courseSimpleAverage=completedCurrentGradedCount>0?round2(courseSimpleSum/completedCurrentGradedCount):null;
    const combinedWeightedAverage=weightedAverage;

    return {
      totalDegreeCredits,
      recognizedCredits:round2(recognizedCredits),
      passedCurrentCredits:round2(passedCurrentCredits),
      passedCredits,
      activeEnrolledCredits:round2(activeEnrolledCredits),
      remainingCredits,
      degreePercentage,
      projectedCredits,
      projectedPercentage,
      passedSubjectsCount,
      gradedCurrentCount,
      weightedAverage,
      simpleAverage,
      courseWeightedAverage,
      courseSimpleAverage,
      combinedWeightedAverage
    };
  }

  const api={
    round2,
    parseGrade,
    academicLabel,
    gradeColor,
    calculateGrade,
    requiredGrade,
    cleanEvaluations,
    computeAcademicSummary
  };

  root.CampusEvalCore=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);


