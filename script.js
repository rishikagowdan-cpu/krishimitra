// ===== Fill these in after hardware testing =====
const CHANNEL_ID = "";   // ThingSpeak channel ID
const READ_KEY = "";     // Read API key (leave empty for a public channel)
// field1 = moisture %, field2 = temperature, field3 = humidity, field4 = pump (1 = ON)

const $ = id => document.getElementById(id);
const live = CHANNEL_ID !== "";
let data = [], chart;

// Sample data that follows the 30% / 45% pump rule
let moisture = 42, pump = false;
function sample(time){
  moisture += pump ? 5 : -3;
  if (moisture < 30) pump = true;
  if (moisture > 45) pump = false;
  return {time, m:moisture, t:+(27+Math.random()*3).toFixed(1), h:Math.round(55+Math.random()*10), p:pump};
}

const num = v => v === null || v === undefined || v === "" || isNaN(v) ? null : +v;
async function load(){
  if (!live){
    if (!data.length) for (let i=19;i>=0;i--) data.push(sample(new Date(Date.now()-i*15000)));
    else { data.push(sample(new Date())); data.shift(); }
    return render();
  }
  try{
    const r = await fetch(`https://api.thingspeak.com/channels/${CHANNEL_ID}/feeds.json?results=20&api_key=${READ_KEY}`);
    if (!r.ok) throw new Error();
    const j = await r.json();
    data = j.feeds.map(f => ({time:new Date(f.created_at), m:num(f.field1), t:num(f.field2), h:num(f.field3), p:num(f.field4)===1}));
    render();
  }catch(e){ showAlert("Could not reach ThingSpeak. Check the channel ID, key and internet connection.", true); }
}

function showAlert(text,bad){ $("alert").textContent = text; $("alert").className = bad ? "bad" : ""; }
const show = (v,u) => v === null ? "No data" : v + u;

function render(){
  const d = data[data.length-1];
  if (!d) return showAlert("No readings yet. Power on the ESP32 and wait for its first upload.", true);
  const old = live && Date.now() - d.time > 120000;
  const invalid = d.m === null || d.m < 0 || d.m > 100;
  $("source").textContent = live ? "Showing readings from your sensors." : "Showing SAMPLE DATA. These are not real sensor readings.";
  $("m").textContent = show(d.m,"%"); $("big").textContent = show(d.m,"%");
  $("water").style.height = (invalid ? 0 : d.m) + "%";
  $("t").textContent = show(d.t," °C"); $("h").textContent = show(d.h,"%");
  $("p").textContent = d.p ? "ON" : "OFF";
  $("a").textContent = old ? "Offline" : d.p ? "Watering" : "Monitoring";
  if (old) showAlert("Device offline: last reading was at " + d.time.toLocaleString() + ".", true);
  else if (invalid) showAlert("Invalid moisture reading. Check the sensor wiring.", true);
  else if (d.m < 30) showAlert("Dry soil alert: moisture is below 30%.", true);
  else showAlert(d.p ? "Watering in progress." : "Soil moisture is fine.", false);

  $("rows").innerHTML = data.slice(-8).reverse().map(x => `<tr><td>${x.time.toLocaleTimeString()}</td><td>${show(x.m,"%")}</td><td>${show(x.t," °C")}</td><td>${show(x.h,"%")}</td><td>${x.p?"ON":"OFF"}</td></tr>`).join("");
  const events = data.filter((x,i) => i && x.p !== data[i-1].p).slice(-4).reverse();
  $("log").innerHTML = events.length ? events.map(x => `<li>${x.time.toLocaleTimeString()}: pump turned ${x.p?"ON":"OFF"}</li>`).join("") : "<li>No pump changes in recent readings.</li>";

  const tips = [];
  if (!invalid && d.m < 30) tips.push("Soil is dry. Check that the tank has water and the pipe is not blocked.");
  else if (!invalid && d.m > 70) tips.push("Soil is very wet. Avoid extra watering and check drainage.");
  else tips.push("Keep checking the moisture trend before changing the watering thresholds.");
  if (d.t > 35) tips.push("High temperature. Water in the early morning or evening to reduce evaporation.");
  if (d.h !== null && d.h > 80) tips.push("High humidity. Watch leaves for signs of fungal disease.");
  tips.push("Mulch around plants to help the soil hold water.");
  $("advice").innerHTML = tips.map(x => `<li>${x}</li>`).join("");
  draw();
}

function draw(){
  if (!window.Chart) return;
  const labels = data.map(x => x.time.toLocaleTimeString());
  const sets = [["Moisture %","m","#6b7a2a"],["Temperature °C","t","#a8713a"],["Humidity %","h","#2f6b47"]]
    .map(([label,k,c]) => ({label, data:data.map(x=>x[k]), borderColor:c, backgroundColor:c, tension:.3, pointRadius:2}));
  if (chart){ chart.data = {labels, datasets:sets}; return chart.update("none"); }
  Chart.defaults.color = getComputedStyle(document.body).color;
  chart = new Chart($("chart"), {type:"line", data:{labels, datasets:sets}, options:{maintainAspectRatio:false, scales:{y:{min:0,max:100}}}});
}

load();
setInterval(load, 15000);
