export async function generateInsight(prompt: string) {

const response = await fetch(
"https://meuapp-api.vercel.app/api/insight",
{
method: "POST",

headers:{
"Content-Type":"application/json"
},

body: JSON.stringify({
prompt
})

});

if(!response.ok){

throw new Error("Erro API");

}

const data = await response.json();

return data.text;

}
