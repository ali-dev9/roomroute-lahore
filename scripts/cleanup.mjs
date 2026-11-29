const response=await fetch('http://127.0.0.1:8787/api/admin/cleanup',{method:'POST',headers:{Origin:'http://127.0.0.1:5173','Content-Type':'application/json','X-Local-Admin':'roomroute-local-reviewer'},body:'{}'});
if(!response.ok)throw Error('Local authenticated cleanup failed: '+response.status);console.log(await response.json());
