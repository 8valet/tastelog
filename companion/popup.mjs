import {preview} from './links.mjs';
const form=document.querySelector('form');
const input=form.elements.namedItem('origin');
input.value=(await chrome.storage.local.get('origin')).origin??'';
form.addEventListener('submit',async e=>{
  e.preventDefault();
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const url=preview(input.value,tab.url);
    await chrome.storage.local.set({origin:new URL(url).origin});
    await chrome.tabs.create({url});
    window.close();
  }catch(error){document.querySelector('[role=status]').textContent=error.message;}
});
