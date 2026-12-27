import type { Gear } from './catalog';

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
        <span class="direction-l" id="signal-left">◀</span>
        <svg id="tachometer" viewBox="0 0 260 260" preserveAspectRatio="xMidYMid meet" role="gauge" aria-label="Tachometer" tabindex="0">
          <defs>
            <filter id="tach-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <radialGradient id="tach-dial" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#101914"/><stop offset="100%" stop-color="#0a0e0c"/></radialGradient>
          </defs>
          <path id="tach-track-left" d="M74.9 74.9 A78 78 0 0 1 74.9 185.1" fill="none" stroke="#142019" stroke-width="7" stroke-linecap="round"/>
          <path id="tach-track-right" d="M185.1 185.1 A78 78 0 0 1 185.1 74.9" fill="none" stroke="#142019" stroke-width="7" stroke-linecap="round"/>
          <path id="tach-fill-left" d="M74.9 74.9 A78 78 0 0 1 74.9 185.1" fill="none" stroke="#ff6b6b" stroke-width="6" stroke-linecap="round" filter="url(#tach-glow)" stroke-dasharray="122.5 122.5" stroke-dashoffset="122.5"/>
          <path id="tach-fill-right" d="M185.1 185.1 A78 78 0 0 1 185.1 74.9" fill="none" stroke="#0ff28a" stroke-width="6" stroke-linecap="round" filter="url(#tach-glow)" stroke-dasharray="122.5 122.5" stroke-dashoffset="122.5"/>
          <circle cx="130" cy="130" r="90" fill="url(#tach-dial)" fill-opacity=".85" stroke="#0ff28a" stroke-width="1.5" stroke-opacity=".55"/>
          <g id="tach-ticks">
            <path d="M130 34 V 40" fill="none" stroke="#0ff28a" stroke-width="1.2" stroke-opacity=".45"/>
            <path d="M226 130 H 232" fill="none" stroke="#0ff28a" stroke-width="1.2" stroke-opacity=".45"/>
            <path d="M130 226 V 220" fill="none" stroke="#0ff28a" stroke-width="1.2" stroke-opacity=".45"/>
            <path d="M34 130 H 40" fill="none" stroke="#0ff28a" stroke-width="1.2" stroke-opacity=".45"/>
          </g>
          <g id="tach-numbers">
            <text id="tach-num-0" x="59.3" y="200.7" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">0</text>
            <text id="tach-num-1" x="71.8" y="210.1" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">1</text>
            <text id="tach-num-2" x="85.1" y="218.2" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">2</text>
            <text id="tach-num-3" x="99.4" y="224.2" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">3</text>
            <text id="tach-num-4" x="114.5" y="227.8" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">4</text>
            <text id="tach-num-5" x="130" y="229" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">5</text>
            <text id="tach-num-6" x="145.5" y="227.8" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">6</text>
            <text id="tach-num-7" x="160.6" y="224.2" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">7</text>
            <text id="tach-num-8" x="174.9" y="218.2" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">8</text>
            <text id="tach-num-9" x="188.2" y="210.1" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">9</text>
            <text id="tach-num-10" x="200" y="200" text-anchor="middle" dominant-baseline="middle" fill="#8fa894" font="700 11px Consolas,'Courier New',monospace">10</text>
          </g>
          <g id="tach-needle">
            <line id="tach-needle-line" x1="130" y1="130" x2="130" y2="215" stroke="#ff3b3b" stroke-width="3.5" stroke-linecap="round" filter="url(#tach-glow)" transform="rotate(225,130,130)"/>
            <circle cx="130" cy="130" r="4.5" fill="#ff3b3b"/>
          </g>
          <g id="tach-gears">
            <text id="tach-gear-P" data-gear="P" x="91.8" y="91.8" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">P</text>
            <text id="tach-gear-R" data-gear="R" x="100" y="85.1" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">R</text>
            <text id="tach-gear-N" data-gear="N" x="109.3" y="80.1" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">N</text>
            <text id="tach-gear-1" data-gear="1" x="119.5" y="77" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">1</text>
            <text id="tach-gear-2" data-gear="2" x="130" y="76" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">2</text>
            <text id="tach-gear-3" data-gear="3" x="140.5" y="77" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">3</text>
            <text id="tach-gear-4" data-gear="4" x="150.7" y="80.1" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">4</text>
            <text id="tach-gear-5" data-gear="5" x="160" y="85.1" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">5</text>
            <text id="tach-gear-6" data-gear="6" x="168.2" y="91.8" text-anchor="middle" fill="#6b7e74" font="700 12px Consolas,'Courier New',monospace">6</text>
          </g>
          <text id="tach-speed" x="130" y="160" text-anchor="middle" fill="#e8fff4" font="800 28px Consolas,'Courier New',monospace">0</text>
          <text id="tach-unit" x="130" y="177" text-anchor="middle" fill="#8fa894" font="700 10px Consolas,'Courier New',monospace">KM/H</text>
          <g id="tach-toggle" role="button" tabindex="0" aria-label="Toggle speed unit between KM/H and MPH">
            <rect x="84" y="242" width="92" height="16" rx="8" fill="#0e1712" stroke="#0ff28a" stroke-width="1.2"/>
            <text id="tach-toggle-label" x="130" y="254" text-anchor="middle" fill="#0ff28a" font="700 10px Consolas,'Courier New',monospace">KM/H · mph</text>
          </g>
        </svg>
        <span class="direction-r" id="signal-right">▶</span>
      </div>
      <div class="cluster-bottom"><span id="engine-light" class="engine-on">${icon('engine',16)}<span>ENGINE</span></span><span id="headlight-indicator">${icon('lights',16)}</span><span id="sensor" title="Parking sensor"></span></div>
      <div id="damage-status" class="damage-status" hidden><meter id="damage-meter" min="0" max="100" value="0" aria-label="Body damage"></meter><strong id="damage-value">0%</strong></div>
    </div>
  </div>
</div>
<div id="overlay" hidden></div>
<div id="toast" role="status" hidden></div>
<div id="loading"><div class="brand-icon">${icon('brand',38)}</div><h1>PARKSHIFT <span>3D</span></h1><p id="loading-label">Preparing the simulator</p><progress max="100" value="12" id="loading-bar"></progress></div>`;

const BAR_LENGTH=122.5;
export function updateTachometer({rpm,speedKmh,gear,nitro,handbrake,unit}:{
  rpm:number;speedKmh:number;gear:Gear;nitro:number;handbrake:number;unit:'kmh'|'mph'}){
  const svg=document.getElementById('tachometer') as unknown as SVGSVGElement;
  if(!svg)return;
  const needle=document.getElementById('tach-needle-line') as SVGLineElement|null;
  if(needle){
    const r=Math.max(0,Math.min(10,rpm));
    needle.setAttribute('transform',`rotate(${225-r*9},130,130)`);
  }
  const speedEl=document.getElementById('tach-speed');
  if(speedEl)speedEl.textContent=String(Math.round(speedKmh));
  const unitEl=document.getElementById('tach-unit');
  if(unitEl)unitEl.textContent=unit==='kmh'?'KM/H':'MPH';
  const toggleLabel=document.getElementById('tach-toggle-label');
  if(toggleLabel)toggleLabel.textContent=unit==='kmh'?'KM/H · mph':'km/h · MPH';
  for(const g of ['P','R','N','1','2','3','4','5','6']){
    const el=document.getElementById('tach-gear-'+g);
    if(el)el.setAttribute('fill',g===gear?'#0ff28a':'#6b7e74');
  }
  const fill=(id:string,level:number)=>{
    const el=document.getElementById(id) as SVGPathElement|null;
    if(el)el.setAttribute('stroke-dashoffset',String(BAR_LENGTH*Math.max(0,Math.min(1,1-level))));
  };
  fill('tach-fill-right',nitro);
  fill('tach-fill-left',handbrake);
}
