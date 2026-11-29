"""Apply the authored Web entry to one successful local Unity build."""
from pathlib import Path
import argparse
import shutil

IDENTITY = {
    'field': ('Starter Tank', 'Loading field assembly', 'Interactive starter tank scene', 'Starter Tank Art Slice'),
    'review': ('Battlefield Review', 'Loading battlefield review', 'Interactive battlefield review', 'Battlefield Review'),
    'gallery': ('Parts Gallery', 'Loading parts gallery', 'Interactive parts gallery', 'Parts Gallery'),
    'last-stand': ('Last Stand', 'Loading Last Stand', 'Interactive Last Stand', 'Last Stand Prototype'),
}
RETURN_STYLE = ''':root{--nav-height:104px}
#last-stand-nav{box-sizing:border-box;height:var(--nav-height);display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;align-items:center;gap:4px 12px;padding:8px max(16px,env(safe-area-inset-right)) 8px max(16px,env(safe-area-inset-left));border-bottom:1px solid #725b38;background:#242a26;color:#c5a25e;font-size:14px;font-weight:700;letter-spacing:.08em}
#last-stand-loss{grid-column:1/-1;margin:0;color:#ddd1b7;font-size:14px;font-weight:400;line-height:1.4;letter-spacing:normal}
canvas{height:calc(100vh - var(--nav-height))}
#loading{top:var(--nav-height)}
#last-stand-return{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border:1px solid #a98a52;border-radius:4px;background:#303a31;color:#f2e3c5;font-size:14px;font-weight:700;letter-spacing:.02em;text-decoration:none;white-space:nowrap}
#last-stand-return:hover,#last-stand-return:focus-visible{background:#38443a;border-color:#d4b772;color:#fff3d8}
#last-stand-return:focus-visible{outline:3px solid #e7cb83;outline-offset:3px}
#last-stand-return .short{display:none}
#retry{display:none;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:1px solid #a98a52;border-radius:4px;color:#f2e3c5;text-decoration:none}
#retry:hover,#retry:focus-visible{background:#38443a;color:#fff3d8}
#retry:focus-visible{outline:3px solid #e7cb83;outline-offset:3px}
@media(max-width:900px){:root{--nav-height:124px}#last-stand-return .full{display:none}#last-stand-return .short{display:inline}}
@media(max-width:560px){:root{--nav-height:156px}#last-stand-nav{padding-inline:10px}#last-stand-return{padding:0 10px}}
@media(max-width:360px){:root{--nav-height:188px}}'''
LEGACY_BOOTSTRAP = """config.showBanner=(message,type)=>{console[type==='error'?'error':'warn'](message);if(type==='error')showError(message)};
function showError(message){document.querySelector('#loading').style.display='grid';document.querySelector('#status').textContent='Scene could not load';const e=document.querySelector('#error');e.style.display='block';e.textContent=String(message)}
createUnityInstance(canvas,config,p=>document.querySelector('#progress').value=p).then(()=>{document.querySelector('#loading').style.display='none';canvas.focus();console.info('ST_WEB_LOADED')}).catch(showError);"""
LAST_STAND_BOOTSTRAP = """let campaignPhase='loading';
config.showBanner=(message,type)=>{console[type==='error'?'error':'warn'](message);if(type==='error')showError(message)};
function showError(message){campaignPhase='error';console.error('Last Stand load failed',message);document.querySelector('#loading').style.display='grid';document.querySelector('#status').textContent='Scene could not load';document.querySelector('#progress').style.display='none';const e=document.querySelector('#error');e.style.display='block';e.textContent='Last Stand could not start. Check your connection and try again.';document.querySelector('#retry').style.display='inline-flex'}
// Register before Unity: native Return/Retry keep normal browser activation.
const wrapperKeyboardControls=[document.querySelector('#last-stand-return'),document.querySelector('#retry')];
let lastStandInstance;
// A browser-owned exclusive lock serializes the entire profile writer. The
// lock lasts for this document, including hidden combat; closing it releases
// ownership. A second tab can inspect the saved profile but cannot spend it.
window.__lastStandSaveWriter=false;
function acquireLastStandSave(){
  if(!navigator.locks || typeof navigator.locks.request!=='function')return Promise.resolve(false);
  return new Promise(resolve=>{
    navigator.locks.request('singedTerra.lastStand.prototype.v1',{mode:'exclusive',ifAvailable:true},lock=>{
      window.__lastStandSaveWriter=!!lock;resolve(!!lock);
      if(lock)return new Promise(()=>{});
    }).catch(()=>resolve(false));
  });
}
document.querySelector('#last-stand-return').addEventListener('click',event=>{
  if(campaignPhase==='ready' && typeof lastStandInstance?.SendMessage==='function'){event.preventDefault();canvas.focus();lastStandInstance.SendMessage('LastStandBrowserBridge','RequestReturn','');}
});
function navigateCanvas(direction){if(campaignPhase==='ready' && typeof lastStandInstance?.SendMessage==='function')lastStandInstance.SendMessage('LastStandLoopHud','NavigateKeyboard',direction)}
function campaignFocus(){
  const active=document.activeElement;
  if(active===canvas)return 'canvas';
  if(active===wrapperKeyboardControls[0])return 'return';
  if(active===wrapperKeyboardControls[1])return 'retry';
  return 'none';
}
function campaignState(){
  const keyboard=campaignPhase==='ready' && typeof lastStandInstance?.SendMessage==='function';
  return {surface:'last-stand',phase:campaignPhase,focus:campaignFocus(),availableActions:keyboard?['next','previous','return']:['return']};
}
async function registerCampaignTools(){
  const registry=document.modelContext;
  if(typeof registry?.registerTool!=='function')return;
  const registration=new AbortController();
  const toolOptions={signal:registration.signal};
  const actions=['next','previous','return'];
  function objectInput(input){return input!==null && typeof input==='object' && !Array.isArray(input);}
  try{
    await registry.registerTool({
        name:'singedterra_campaign_state',
        description:'Read Last Stand player loading status and the campaign controls currently available.',
        annotations:{debugging:true,readOnlyHint:true},
        inputSchema:{type:'object',properties:{},additionalProperties:false},
        execute(input){
          if(!objectInput(input) || Object.keys(input).length!==0)throw new TypeError('Expected an empty object.');
          return campaignState();
        }
      },toolOptions);
    await registry.registerTool({
        name:'singedterra_campaign_action',
        description:'Move keyboard selection to the next or previous Unity control, or request Return to Campaigns through the player.',
        annotations:{debugging:true},
        inputSchema:{type:'object',properties:{action:{type:'string',enum:actions}},required:['action'],additionalProperties:false},
        execute(input){
          if(!objectInput(input) || Object.keys(input).length!==1 || !Object.hasOwn(input,'action') || !actions.includes(input.action))
            throw new TypeError('Expected one supported campaign action.');
          const action=input.action;
          if(!campaignState().availableActions.includes(action))throw new Error('Campaign control unavailable.');
          if(action==='return')document.querySelector('#last-stand-return').click();
          else moveCampaignSelection(action);
          return campaignState();
        }
      },toolOptions);
  }catch{registration.abort();}
}
// A pointer must keep the revealed Unity target stationary between down/up.
// Focus synchronously before Unity sees down; only this focus event suppresses
// keyboard entry, so later Tab/programmatic focus retains normal navigation.
let pointerFocus=false;
let keyboardEntry='enter-first';
canvas.addEventListener('pointerdown',()=>{
  pointerFocus=true;
  try{canvas.focus({preventScroll:true})}finally{pointerFocus=false}
},true);
canvas.addEventListener('focus',()=>{if(!pointerFocus)navigateCanvas(keyboardEntry)});
canvas.addEventListener('blur',()=>navigateCanvas('leave'));
window.addEventListener('st-last-stand-keyboard-exit',()=>document.querySelector('#last-stand-return').focus());
function moveCampaignSelection(direction){
  if(document.activeElement===canvas){navigateCanvas(direction);return;}
  keyboardEntry=direction==='previous'?'enter-last':'enter-first';
  try{canvas.focus();}finally{keyboardEntry='enter-first';}
}
function keepWrapperKeyboard(event){
  if(wrapperKeyboardControls.includes(event.target)){event.stopImmediatePropagation();return}
  if(event.key==='Tab'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
    event.stopImmediatePropagation();
    if(event.target===canvas && campaignPhase==='ready' && typeof lastStandInstance?.SendMessage==='function'){
      event.preventDefault();if(event.type==='keydown'&&!event.repeat)navigateCanvas(event.shiftKey?'previous':'next');
    }
  }
}
['keydown','keyup','keypress'].forEach(type=>window.addEventListener(type,keepWrapperKeyboard,true));
// Optional browser integration must never delay or interrupt the Unity loader.
registerCampaignTools().catch(()=>{});
function revealCampaignWhenReady(){
  if(campaignPhase!=='loading')return;
  // The exported loader resolves before Unity constructs the HUD. Its browser
  // bridge sets this flag after the HUD exists, during the scene's initialization.
  if(lastStandInstance.Module?.lastStandBrowserInitialized!==true){
    window.requestAnimationFrame(revealCampaignWhenReady);
    return;
  }
  campaignPhase='ready';
  document.querySelector('#loading').style.display='none';
  if(document.activeElement===canvas)navigateCanvas('enter-first');
  else canvas.focus();
  console.info('ST_WEB_LOADED');
}
if(typeof createUnityInstance !== 'function')showError('Unity loader unavailable');
else acquireLastStandSave().then(()=>createUnityInstance(canvas,config,p=>document.querySelector('#progress').value=p)).then(instance=>{lastStandInstance=instance;revealCampaignWhenReady();}).catch(showError);"""

def render_web_entry(build: Path, scene: str, root: Path) -> str:
    text = (root / 'Tools/web-index-template.html').read_text(encoding='utf-8')
    for token, value in zip(('TITLE', 'LOADING', 'CANVAS_LABEL', 'PRODUCT'), IDENTITY[scene]):
        text = text.replace('__' + token + '__', value)
    last_stand = scene == 'last-stand'
    text = text.replace('__RETURN_STYLE__', RETURN_STYLE if last_stand else '')
    text = text.replace('__RETURN_LINK__',
                        '<nav id="last-stand-nav" aria-label="Last Stand navigation"><span>LAST STAND</span>'
                        '<a id="last-stand-return" href="../#campaigns/last-stand" aria-label="Return to Campaigns" aria-describedby="last-stand-loss">'
                        '<span class="full" aria-hidden="true">← Return to Campaigns</span>'
                        '<span class="short" aria-hidden="true">← Campaigns</span></a>'
                        '<p id="last-stand-loss">Return or reload safely: Resume Run restores your last saved wave, paused. '
                        'Only progress since that checkpoint is replayed. Saves and earned rewards stay in this browser.</p></nav>'
                        if last_stand else '')
    text = text.replace('__RETRY_LINK__', '<a id="retry" href="">Retry</a>' if last_stand else '')
    text = text.replace('__BOOTSTRAP__', LAST_STAND_BOOTSTRAP if last_stand else LEGACY_BOOTSTRAP)
    for token, pattern in [('LOADER', '*.loader.js'), ('FRAMEWORK', '*.framework.js'),
                           ('DATA', '*.data'), ('WASM', '*.wasm')]:
        paths = list((build / 'Build').glob(pattern))
        if len(paths) != 1:
            raise SystemExit('Expected one ' + pattern)
        text = text.replace('__' + token + '__', paths[0].relative_to(build).as_posix())
    return text

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build', type=Path)
    parser.add_argument('--scene', choices=IDENTITY, default='field')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    build = args.build.resolve()
    if not build.is_relative_to(root / 'Builds'):
        raise SystemExit('Expected task-owned build')
    text = render_web_entry(build, args.scene, root)
    original = root / 'Evidence' / ('original-index-' + build.name + '.html')
    if original.exists():
        raise SystemExit('Entry already processed; inspect before overwriting')
    shutil.copy2(build / 'index.html', original)
    (build / 'index.html').write_text(text, encoding='utf-8')
    print('Web entry prepared at ' + str(build))

if __name__ == '__main__':
    main()
