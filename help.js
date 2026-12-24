const st=document.createElement('style');
st.textContent=`#hb{position:absolute;inset-inline-end:1rem;top:calc(env(safe-area-inset-top) + .7rem);display:flex;gap:.45rem}
#hb button{width:2.2rem;height:2.2rem;padding:0;border-radius:50%;display:grid;place-items:center;font-size:1.1rem;font-weight:800;box-shadow:none}
#rf{background:var(--accT);color:var(--acc)}
#hp{background:var(--acc);color:var(--onAcc);box-shadow:0 3px 0 var(--sh)}
#hb .spin .ico{animation:rot .8s linear infinite}
.hlp{margin:.1rem 0 .8rem;padding-inline-start:1.2rem;line-height:1.5}.hlp li{margin-bottom:.35rem}
.vt{display:flex;align-items:center;justify-content:space-between;margin:.1rem 0 .7rem}
.vt .seg button{padding:.45rem 1rem;font-size:.85rem}
.vt .wn{display:flex;gap:.35rem}
.vt .wn button{width:2.2rem;height:2.2rem;padding:0;border-radius:50%;background:var(--accT);color:var(--acc);box-shadow:none;font-size:1.2rem;line-height:1}
.wd{background:var(--card);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.4rem;padding:.7rem .8rem;margin-bottom:.6rem}
.wd.t{border-color:color-mix(in srgb,var(--acc) 45%,var(--line));box-shadow:0 3px 0 color-mix(in srgb,var(--acc) 45%,var(--line))}
.wd.s .wh b{color:var(--acc)}
.wh{display:flex;align-items:baseline;gap:.5rem;width:100%;background:none;color:var(--ink);box-shadow:none;padding:.1rem .2rem .45rem;text-align:start;border-radius:.6rem}
.wh b{font-size:1.02rem}.wh span{color:var(--mute);font-size:.82rem}.wh .wk2{margin-inline-start:auto}
.wm{display:flex;align-items:center;gap:.6rem;width:100%;background:color-mix(in srgb,var(--c) 10%,var(--card));color:var(--ink);box-shadow:none;border-radius:.9rem;padding:.55rem .7rem;margin-bottom:.35rem;text-align:start;font-weight:600;font-size:.92rem}
.wm i{width:.5rem;height:.5rem;border-radius:50%;background:var(--c);flex:none}
.wm .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wm .ok{font-size:.8rem}
.wa{display:flex;flex-wrap:wrap;gap:.35rem}.wa .cp{padding:.3rem .7rem;font-size:.8rem}
.sg{margin:-.2rem 0 .6rem}
.sgr{display:flex;justify-content:space-between;align-items:center;gap:.6rem;width:100%;background:var(--card);color:var(--ink);border:2px solid var(--line);box-shadow:0 2px 0 var(--line);border-radius:1rem;padding:.6rem .85rem;margin-bottom:.4rem;font-weight:600;text-align:start}
.sgr span{color:var(--mute);font-weight:500;font-size:.8rem;flex:none}
.sgr,[data-gp]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.rm{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:.5rem;margin:0 0 .9rem}
.rm>div{background:var(--card);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.2rem;padding:.6rem .4rem;text-align:center}
.rm b{display:block;font-size:1.15rem;letter-spacing:-.02em}.rm span{color:var(--mute);font-size:.76rem}
.rs{display:flex;align-items:center;justify-content:space-between;background:var(--card);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.4rem;padding-block:.6rem;padding-inline:1rem .8rem;margin-bottom:.4rem;font-weight:650}
.stp{display:flex;align-items:center;gap:.7rem}.stp button{width:2.2rem;height:2.2rem;padding:0;border-radius:50%;font-size:1.2rem;line-height:1}.stp b{min-width:2.2rem;text-align:center;font-variant-numeric:tabular-nums}
.ing{background:var(--card);border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.4rem;padding:.3rem 1rem;margin-bottom:.4rem}
.ig{display:flex;justify-content:space-between;gap:.8rem;padding:.5rem 0;border-bottom:1px solid var(--line)}.ig:last-child{border:0}.ig span{min-width:0;text-transform:capitalize}.ig b{flex:none;font-variant-numeric:tabular-nums;color:var(--acc)}
.seg.w{display:flex}.seg.w button{flex:1;padding:.6rem}
.lg h4{color:var(--ink);margin:1rem 0 .25rem}.lg p,.lg li{font-size:.92rem;line-height:1.5;margin:0 0 .4rem}.lg ul{padding-inline-start:1.2rem;margin:0}`;
document.head.append(st);
export const HELP={
plan:{t:'Planning meals',b:['Swipe the strip of days left or right to move between days.','Tap Breakfast, Lunch or Dinner to add a meal. Tap a meal to open it, mark it as eaten or remove it.','Tap Week at the top to see the whole week at once.','Tap Recipes to browse or plan any saved recipe.']},
week:{t:'Week view',b:['Each card is one day. Tap the day name to open that day.','Tap a meal to open it, or tap + Lunch (and so on) to add one.','Use the arrows to change week, or tap Day to go back.']},
add:{t:'Adding a meal',b:['In the simple planner, meals you have planned before show up as you type. Tap one to reuse it, or press and hold to remove it from the suggestions.','With the full kitchen, tap Find recipe online or paste your ingredients. Prepd works out the amounts and what to buy.','Tap Surprise me for a random idea. Add it or show another. Pick your cuisines in Settings.']},
pantry:{k:1,t:'Pantry',b:['Items that expire first are at the top. Expiry dates are filled in for you.','On a highlighted item, tap Used, Freeze or Tossed to keep your pantry right.','Tap + to add an item, Scan receipt to add a whole shop, or tap any item to edit it.']},
checkin:{k:1,t:'Pantry check',b:['Mark each item Fine, Low or Out. Items you skip stay as they are.','Marked items slide away. Low and Out items update your pantry and grocery list.']},
receipt:{k:1,t:'Scan or paste items',b:['Take a photo of a receipt, or type or paste items, one per line. Prepd double-checks faint or small print when needed.','Check the names, amounts and expiry dates. Tap Show receipt line to see the original line when you are unsure.','Tap Add to pantry when it looks right.']},
soon:{k:1,t:'Use these soon',b:['These meals use things that are about to expire.','Tap Plan to put one on today. More ideas open a recipe search.']},
grocery:{t:'Grocery list',b:['In the full kitchen, meals you plan add missing ingredients here by themselves.','Tick the circle when you buy something. It moves to Checked off at the bottom, and in the full kitchen to your pantry.','Type a name to see items you added before. Tap one to fill it in, or press and hold to remove it.','Use the list menu at the top to keep separate lists, and + to add your own items.']},
steps:{t:'Recipe and timers',b:['Use the − and + to scale the portions. The ingredient amounts change with it.','Tap Add to meal plan to put the recipe on any day.','Tap the circle when you finish a step.','Tap a time to start a timer. You can run several at once, and you get an alert when one ends.']},
settings:{t:'Settings',b:['Turn Pantry & recipes on or off. Your data is kept either way.','Set pack sizes, staples, favourite cuisines and reminders.','Open Recipes to browse everything you saved.','Add a passkey to sign in with your fingerprint or face. Save your recovery codes to reset your password if you forget it. Sign in on each device to keep them in sync, and tap the refresh button at the top to sync right away.','Prepd does not ask for your email. Your account is a username and a password. If you lose your password, reset it with a saved recovery code or a passkey.']}
};
