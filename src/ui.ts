const icons:Record<string,string>={
 brand:'M3 17 9 7h3l-6 10zm7 0 6-10h5l-3.5 6H14l-2.4 4z',
 camera:'M4 7h4l2-3h5l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
 expand:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
 pause:'M9 5v14m6-14v14',
 map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2',
 target:'M12 21s6-4.4 6-11a6 6 0 1 0-12 0c0 6.6 6 11 6 11zm0-9a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
 impact:'M12 3 2 20h20L12 3zM12 9v5m0 3v.1',
 reset:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
 chevron:'m9 18 6-6-6-6',
 close:'m6 6 12 12M18 6 6 18',
 compass:'m12 3 6 16-6-4-6 4 6-16z',
 lights:'M10 6a6 6 0 0 1 0 12H5V6zm6 3 5-2m-5 5h5m-5 3 5 2',
 engine:'M8 5h8m-4 0v3M4 10h3l2-2h7l2 3h3v6h-3l-2 2H8l-2-3H4zm-2 1v6',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M10 3h4l.5 2 2 .9 2-.6 2.7 2.7-.6 2 .9 2 2 .5v4l-2 .5-.9 2 .6 2-2.7 2.7-2-.6-2 .9-.5 2h-4l-.5-2-2-.9-2 .6-2.7-2.7 .6-2-.9-2-2-.5v-4l2-.5.9-2-.6-2 2.7-2.7 2 .6 2-.9z',
 arrow:'M12 20V4m-6 6 6-6 6 6'
};
export function icon(name:string,size=19) {
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(name==='brand'?'currentColor':'none')+'" stroke="'+(name==='brand'?'none':'currentColor')+'" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
}
export const element=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
export const hudMarkup=`
<div id="hud">
  <div id="impact-flash" aria-hidden="true"></div>
  <header class="topbar">
    <button class="brand" data-action="menu" aria-label="Main menu"><span class="brand-icon">${icon('brand',28)}</span><span>PARKSHIFT<span class="brand-version">3D</span><small>PARKING SIMULATOR</small></span></button>
    <div class="location"><span class="location-mark"></span><span id="mapTitle">Driving Academy</span><i></i><span id="modeTitle">Career</span></div>
    <div class="actions">
      <button class="icon-btn" data-action="camera" title="Change camera (C)" aria-label="Change camera">${icon('camera')}</button>
      <button class="icon-btn" data-action="settings" title="Settings" aria-label="Settings">${icon('settings',17)}</button>
      <button class="icon-btn" data-action="fullscreen" title="Fullscreen" aria-label="Fullscreen">${icon('expand')}</button>
      <button class="icon-btn pause-btn" data-action="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button>
    </div>
  </header>
  <aside class="mission">
    <div class="eyebrow mission-kicker"><span class="led"></span><span id="missionIndex">MISSION 01 / 50</span></div>
    <h1 id="missionTitle">Straight Parking</h1>
    <p id="objective">Drive into the designated bay, stop, and shift into Park.</p>
    <div class="mission-stats">
      <div title="Mission timer">${icon('clock',17)}<span><small>TIME</small><strong id="timer">00:00</strong></span></div>
      <div title="Collisions">${icon('impact',17)}<span><small>HITS</small><strong id="hits">00</strong></span></div>
      <div title="Parking bay distance">${icon('target',17)}<span><small>DISTANCE</small><strong id="distance">17.0 m</strong></span></div>
    </div>
  </aside>
  <div id="waypoint" class="waypoint" aria-hidden="true"><div>P</div><span id="bayRange">17 m</span></div>
  <div class="bottom-controls">
    <div class="mini-wrap">
      <div class="mini-top"><span>NAVIGATION</span><span class="north">N</span></div>
      <button class="map-btn" data-action="map" aria-label="Open map"><canvas width="174" height="174" id="minimap"></canvas></button>
      <div class="mini-bottom"><span class="map-key">M</span> Map <span class="map-sep"></span> <span id="mapSector">ACADEMY</span></div>
    </div>
    <div class="center-controls">
      <div id="park-feedback" class="park-feedback" aria-live="polite"></div>
      <div class="quick-keys"><span><kbd id="kThrottle">W</kbd><kbd id="kLeft">A</kbd><kbd id="kBrake">S</kbd><kbd id="kRight">D</kbd> Drive</span><i></i><span><kbd id="kReverse">R</kbd> Reverse</span><i></i><span><kbd id="kPark">P</kbd> Park</span></div>
    </div>
    <div class="cluster">
      <div class="cluster-top"><span id="camLabel">CHASE CAM</span><span id="fps" hidden></span><button data-action="reset" class="mini-icon" title="Reset vehicle (V)" aria-label="Reset vehicle">${icon('reset',15)}</button></div>
      <div class="speedo">
        <canvas id="gauge" width="224" height="224" aria-hidden="true"></canvas>
        <div class="readout"><span class="direction-l" id="signal-left">◀</span><strong id="speed">0</strong><span class="direction-r" id="signal-right">▶</span><small>km/h</small></div>
        <div class="gears" aria-label="Transmission"><button data-action="gear-P">P</button><button data-action="gear-R">R</button><button data-action="gear-N">N</button><button data-action="gear-D" class="selected">D</button></div>
      </div>
      <div class="cluster-bottom"><span id="engine-light" class="engine-on">${icon('engine',16)}<span>ENGINE</span></span><span id="headlight-indicator">${icon('lights',16)}</span><span id="sensor" title="Parking sensor"></span></div>
      <div id="damage-status" class="damage-status" hidden><meter id="damage-meter" min="0" max="100" value="0" aria-label="Body damage"></meter><strong id="damage-value">0%</strong></div>
    </div>
  </div>
</div>
<div id="overlay" hidden></div>
<div id="toast" role="status" hidden></div>
<div id="loading"><div class="brand-icon">${icon('brand',38)}</div><h1>PARKSHIFT <span>3D</span></h1><p id="loading-label">Preparing the simulator</p><progress max="100" value="12" id="loading-bar"></progress></div>`;

export function drawGauge(canvas:HTMLCanvasElement,speed:number,rpm:number) {
  const g=canvas.getContext('2d')!;
  const c=112,r=93,start=.79*Math.PI,sweep=1.42*Math.PI,max=90;
  g.clearRect(0,0,224,224);
  const housing=g.createLinearGradient(25,20,200,205);
  housing.addColorStop(0,'#222933');housing.addColorStop(.50,'#0c101a');housing.addColorStop(1,'#1a202c');
  g.fillStyle=housing;g.strokeStyle='#919cae82';g.lineWidth=1.5;
  g.beginPath();g.moveTo(77,10);g.lineTo(145,10);g.lineTo(197,42);g.lineTo(211,73);
  g.lineTo(211,154);g.lineTo(186,191);g.lineTo(153,213);g.lineTo(71,213);
  g.lineTo(37,191);g.lineTo(13,154);g.lineTo(13,73);g.lineTo(28,42);g.closePath();g.fill();g.stroke();
  g.strokeStyle='#8fa1b137';g.lineWidth=1;g.beginPath();g.arc(c,c,102,start,start+sweep);g.stroke();
  const redline=start+sweep*.82;
  g.strokeStyle='#ff632c';g.lineWidth=3;g.beginPath();g.arc(c,c,r,redline,start+sweep);g.stroke();
  for(let i=0;i<=45;i++){
    const a=start+i/45*sweep, major=i%10===0||i===45, rr=89, end=major?76:83;
    g.strokeStyle=i>=37?'#ff9b64':major?'#ebf4ff':'#8494a9';g.lineWidth=major?2:1;
    g.beginPath();g.moveTo(c+Math.cos(a)*rr,c+Math.sin(a)*rr);g.lineTo(c+Math.cos(a)*end,c+Math.sin(a)*end);g.stroke();
    if(major) {
      g.font='bold 11px monospace';g.fillStyle=i>=37?'#ffb78d':'#e4ecfa';g.textAlign='center';g.textBaseline='middle';
      g.fillText(String(i*2),c+Math.cos(a)*64,c+Math.sin(a)*64);
    }
  }
  const a=start+Math.min(speed/max,1)*sweep;
  g.save();g.translate(c,c);g.rotate(a);
  g.fillStyle='#ff7a38';g.shadowColor='#ff702d';g.shadowBlur=9;
  g.beginPath();g.moveTo(65,-2.4);g.lineTo(99,0);g.lineTo(65,2.4);g.closePath();g.fill();
  g.restore();
  for(let i=0;i<10;i++){
    const x=65+i*9.5;
    g.fillStyle=i<rpm*10?(i>=8?'#fa682f':'#9dd5e8'):'#52617652';
    g.beginPath();g.moveTo(x,191);g.lineTo(x+6,191);g.lineTo(x+10,185);g.lineTo(x+4,185);g.fill();
  }
}
