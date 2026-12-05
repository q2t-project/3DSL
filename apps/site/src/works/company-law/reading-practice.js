  window.companyReadingPractice=Object.freeze((()=>{
    const fail=()=>{throw new Error("保存した読図課題を読み込めません。");};
    function shape(v,names){
      if(!v||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))||
        Reflect.ownKeys(v).length!==names.length||Reflect.ownKeys(v).some(k=>!names.includes(k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),"value")))fail();
    }
    function dense(v,max){
      if(!Array.isArray(v)||v.length>max||Reflect.ownKeys(v).length!==v.length+1)fail();
      for(let i=0;i<v.length;i++){
        const descriptor=Object.getOwnPropertyDescriptor(v,i);
        if(!descriptor||!Object.hasOwn(descriptor,"value"))fail();
      }
    }
    function count(v,lo,hi){if(!Number.isInteger(v)||v<lo||v>hi)fail();}
    function boolean(v){if(typeof v!=="boolean")fail();}
    function position(v){if(!Number.isFinite(v)||Math.abs(v)>1e9)fail();}
    function evidence(v,t,optional){
      if(optional&&v===null)return;
      shape(v,["condition","edge"]);
      if(v.edge===unknown){if(v.condition!==null)fail();return;}
      count(v.condition,0,t.conditions.length-1);
      if(!routes.get(t.conditions[v.condition].route).edges.includes(v.edge))fail();
    }
    function choice(v,t,optional){
      if(!(optional&&v===null)&&v!==unknown&&!t.choices.some(x=>x.id===v))fail();
    }
    function opened(v,t){
      dense(v,t.conditions.length);if(new Set(v).size!==v.length)fail();
      v.forEach(c=>count(c,0,t.conditions.length-1));
    }
    function visual(v,t,condition){
      if(v===null)return;
      shape(v,["route","scope","selected","camera","fit","size","baseScale"]);
      const routeIds=t.conditions.map(c=>c.route);
      const fit=fitRoutes37(routeIds);dense(v.fit,fit.length);dense(v.size,2);
      if(v.route!==t.conditions[condition].route||v.scope!==routeIds.join("|")||
         !v.fit.every((id,i)=>id===fit[i])||v.fit.length!==fit.length||
         v.selected!==""&&!routes.get(v.route).edges.includes(v.selected))fail();
      shape(v.camera,Object.keys(initial));Object.values(v.camera).forEach(position);
      if(v.camera.zoom<.1||v.camera.zoom>50||Math.abs(v.camera.pitch)>Math.PI/2)fail();
      if(v.size.length!==2||v.size.some(x=>!Number.isFinite(x)||x<1||x>1e6)||!Number.isFinite(v.baseScale)||v.baseScale<1e-8||v.baseScale>1e8)fail();
    }
    function frame(v,practice){
      if(v===null)return;
      shape(v,["experience","index","draft","records","practice","leftDuringQuestions"]);
      if(v.experience!==null&&!Object.hasOwn(labels,v.experience)||v.practice!==practice)fail();
      boolean(v.leftDuringQuestions);count(v.index,0,tasks.length);
      dense(v.records,tasks.length);
      if(v.records.length!==v.index||v.experience===null&&v.index!==0)fail();
      v.records.forEach((r,i)=>{
        shape(r,["choice","evidence","opened"]);choice(r.choice,tasks[i],false);
        evidence(r.evidence,tasks[i],false);opened(r.opened,tasks[i]);
      });
      const d=v.draft;shape(d,["condition","choice","evidence","opened","view"]);
      const t=tasks[v.index];
      dense(d.opened,t?.conditions.length??0);
      if(!t){if(d.condition!==0||d.choice!==null||d.evidence!==null||d.view!==null||!Array.isArray(d.opened)||d.opened.length)fail();return;}
      count(d.condition,0,t.conditions.length-1);choice(d.choice,t,true);evidence(d.evidence,t,true);opened(d.opened,t);visual(d.view,t,d.condition);
    }
    const exportSession=s=>s?{experience:s.experience,index:s.index,records:s.records,practice:s.practice,
      leftDuringQuestions:!!s.leftDuringQuestions,
      draft:{...s.draft,opened:[...s.draft.opened],view:s.draft.view||null}}:null;
    function capture(){
      const active=!trial.hidden;
      const first=exportSession(firstCompleted||(!session?.practice?session:null));
      const practice=exportSession(practiceSession|| (session?.practice?session:null));
      const activeRef=session?(session.practice?"practice":"first"):null;
      const current=activeRef==="first"?first:practice;
      const displayed=active&&graphMounted&&session?.experience&&(review||session.index<tasks.length)?window.trialGraph37.snapshot():null;
      if(displayed&&!review&&current)current.draft.view=displayed;
      const focus=returnTo?.element;
      return {active,activeRef,first,practice,review:review?{index:review.index,condition:review.condition,evidence:review.evidence,view:displayed}:null,
        returnTo:returnTo?{scroll:[returnTo.x,returnTo.y],id:focus?.id||"trial37-start"}:null,
        details:[...get("result-list37").querySelectorAll("details")].map(row=>row.open)};
    }
    function validate(v){
      shape(v,["active","activeRef","first","practice","review","returnTo","details"]);
      boolean(v.active);frame(v.first,false);frame(v.practice,true);dense(v.details,tasks.length);
      if(![null,"first","practice"].includes(v.activeRef)||v.activeRef&&!v[v.activeRef]||v.active&&!v.activeRef||
         v.practice&&v.first?.index!==tasks.length||
         v.details.some(x=>typeof x!=="boolean"))fail();
      if(v.review!==null){
        shape(v.review,["index","condition","evidence","view"]);
        count(v.review.index,0,tasks.length-1);
        const t=tasks[v.review.index];
        count(v.review.condition,0,t.conditions.length-1);evidence(v.review.evidence,t,false);
        visual(v.review.view,t,v.review.condition);
        if(!v.active||v[v.activeRef]?.index!==tasks.length)fail();
      }
      if(v.returnTo!==null){
        shape(v.returnTo,["scroll","id"]);dense(v.returnTo.scroll,2);
        if(!v.active||v.returnTo.scroll.length!==2||
          v.returnTo.scroll.some(x=>!Number.isFinite(x)||x<0||x>1e9)||typeof v.returnTo.id!=="string"||!get(v.returnTo.id))fail();
      }
    }
    function clear(){
      if(graphMounted){window.trialGraph37.clear();graphMounted=false;}
      trial.hidden=true;document.body.classList.remove("trial37-active");
      review=null;returnTo=null;
    }
    function apply(v){
      clear();
      const from=s=>s?{...s,draft:{...s.draft,opened:new Set(s.draft.opened)}}:null;
      const first=from(v.first);
      firstCompleted=first?.index===tasks.length?first:null;
      practiceSession=from(v.practice);
      session=v.activeRef==="first"?first:v.activeRef==="practice"?practiceSession:null;
      get("trial37-start").textContent=session?.index===tasks.length?"読図の回答を見る":session?.experience?"読図を続ける":"初見で図を読む";
      if(!v.active){get("result-list37").replaceChildren();return;}
      returnTo=v.returnTo?{x:v.returnTo.scroll[0],y:v.returnTo.scroll[1],element:get(v.returnTo.id)}:null;
      trial.hidden=false;document.body.classList.add("trial37-active");
      if(!session.experience)newSession();
      else if(v.review){review={...v.review};renderTask();}
      else if(session.index===tasks.length){
        renderResults(false);
        [...get("result-list37").querySelectorAll("details")].forEach((row,i)=>row.open=v.details[i]??true);
      }else renderTask();
    }
    return {capture,validate,clear,apply};
  })());
