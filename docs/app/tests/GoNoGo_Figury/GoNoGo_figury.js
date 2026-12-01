import { core, data, util, visual } from './lib/psychojs-2025.1.1.js';
import { lang, t } from './i18n.js';
import { localizePsychoJSDialogs } from './dialog-i18n.js';

const { PsychoJS } = core;
const { TrialHandler } = data;
const { Scheduler } = util;

// Klawisze akceptowane jako reakcja Go (spacja, Enter, strzałki, +, -).
const RESPONSE_KEYS = ['space', 'return', 'left', 'right', 'up', 'down', 'equal', 'minus', 'num_add', 'num_subtract'];

localizePsychoJSDialogs(lang);

let expName = 'GoNoGo_Figury';
let expInfo = { 'participant': util.pad(Math.floor(Math.random() * 1000000).toString(), 6), 'session': '001' };

const psychoJS = new PsychoJS({ debug: false });
psychoJS.openWindow({ fullscr: true, color: new util.Color('black'), units: 'height' });
psychoJS.schedule(psychoJS.gui.DlgFromDict({ dictionary: expInfo, title: expName }));

const flowScheduler = new Scheduler(psychoJS);
const dialogCancelScheduler = new Scheduler(psychoJS);
psychoJS.scheduleCondition(() => (psychoJS.gui.dialogComponent.button === 'OK'), flowScheduler, dialogCancelScheduler);

flowScheduler.add(updateInfo);
flowScheduler.add(experimentInit);

flowScheduler.add(instructionsRoutineBegin());
flowScheduler.add(instructionsRoutineEachFrame());
flowScheduler.add(instructionsRoutineEnd());

const trainingLoopScheduler = new Scheduler(psychoJS);
flowScheduler.add(trainingLoopBegin(trainingLoopScheduler));
flowScheduler.add(trainingLoopScheduler);
flowScheduler.add(trainingLoopEnd);
flowScheduler.add(postTrainingRoutineBegin());
flowScheduler.add(postTrainingRoutineEachFrame());
flowScheduler.add(postTrainingRoutineEnd());

const blocksLoopScheduler = new Scheduler(psychoJS);
flowScheduler.add(blocksLoopBegin(blocksLoopScheduler));
flowScheduler.add(blocksLoopScheduler);
flowScheduler.add(blocksLoopEnd);

flowScheduler.add(quitPsychoJS, t('quit.thanks'), true);
dialogCancelScheduler.add(quitPsychoJS, t('quit.thanks'), false);

psychoJS.start({ expName, expInfo, resources: [] });

let globalClock, routineTimer;
let instrText, instrKey;
let trialClock, trialKey;
let feedbackText, feedbackClock;
let breakText, breakKey;
let postTrainingText, postTrainingKey;
let goStim, nogoStim;

async function updateInfo() {
  expInfo['date'] = util.MonotonicClock.getDateStr();
  psychoJS.experiment.dataFileName = `./data/${expInfo.participant}_${expName}_${expInfo.date}`;
  return Scheduler.Event.NEXT;
}

async function experimentInit() {
  globalClock = new util.Clock();
  routineTimer = new util.CountdownTimer();

  instrText = new visual.TextStim({ win: psychoJS.window, name: 'instrText', text: t('instructions'), height: 0.05, wrapWidth: 1.5 });
  instrKey = new core.Keyboard({ psychoJS, clock: new util.Clock(), waitForStart: true });

  trialKey = new core.Keyboard({ psychoJS, clock: new util.Clock(), waitForStart: true });
  trialClock = new util.Clock();

  goStim = new visual.Rect({
    win: psychoJS.window, name: 'goStim',
    width: 0.2, height: 0.2,
    fillColor: 'white', lineColor: 'white', lineWidth: 1.5,
    pos: [0, 0], ori: 0.0, opacity: 1.0, autoDraw: false
  });
  nogoStim = new visual.Polygon({
    win: psychoJS.window, name: 'nogoStim',
    edges: 3, radius: 0.14,
    fillColor: 'white', lineColor: 'white', lineWidth: 1.5,
    pos: [0, 0], ori: 0.0, opacity: 1.0, autoDraw: false
  });

  feedbackText = new visual.TextStim({ win: psychoJS.window, name: 'feedbackText', text: '', height: 0.1 });
  feedbackClock = new util.Clock();

  breakText = new visual.TextStim({ win: psychoJS.window, name: 'breakText', text: t('break'), height: 0.05, wrapWidth: 1.5 });
  breakKey = new core.Keyboard({ psychoJS, clock: new util.Clock(), waitForStart: true });

  postTrainingText = new visual.TextStim({
    win: psychoJS.window, name: 'postTrainingText',
    text: t('postTraining'),
    height: 0.05, wrapWidth: 1.5
  });
  postTrainingKey = new core.Keyboard({ psychoJS, clock: new util.Clock(), waitForStart: true });

  window.nousData = [];
  window.blockIndex = 0;
  if (typeof window.electronTest !== 'undefined') {
    psychoJS.experiment.save = () => Promise.resolve();
  }

  // --- Obsluga ekranu dotykowego ---
  window._touchJustStarted = false;
  window._touchPsychoX = null;
  window._touchPsychoY = null;
  window._touchCanvas = null;
  window._mouseJustClicked = false;
  let canvas = (psychoJS.window._renderer && psychoJS.window._renderer.view) || document.querySelector('canvas');
  if (canvas) {
    window._touchCanvas = canvas;
    function touchToPsycho(clientX, clientY) {
      let r = canvas.getBoundingClientRect();
      let aspect = r.width / r.height;
      return {
        x: (2 * (clientX - r.left) / r.width - 1) * aspect,
        y: 1 - 2 * (clientY - r.top) / r.height
      };
    }
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (e.touches.length > 0) {
        let p = touchToPsycho(e.touches[0].clientX, e.touches[0].clientY);
        window._touchJustStarted = true;
        window._touchPsychoX = p.x;
        window._touchPsychoY = p.y;
      }
    }, { passive: false });
    canvas.addEventListener('touchend', function (e) { e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    canvas.addEventListener('pointerdown', function (e) {
      // tylko lewy przycisk myszy (dotyk obsługuje touchstart)
      if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
      if (e.button !== 0) return;
      window._mouseJustClicked = true;
    });
    canvas.addEventListener('mousedown', function (e) {
      // fallback dla przeglądarek bez Pointer Events
      if (e.button !== 0 || e.pointerType) return;
      window._mouseJustClicked = true;
    });
  }

  return Scheduler.Event.NEXT;
}

function instructionsRoutineBegin() {
  return async function () {
    instrKey.keys = undefined; instrKey.clearEvents(); instrKey.start();
    instrText.setAutoDraw(true);
    window._touchJustStarted = false;
    window._mouseJustClicked = false;
    return Scheduler.Event.NEXT;
  }
}
function instructionsRoutineEachFrame() {
  return async function () {
    if (psychoJS.experiment.experimentEnded || psychoJS.eventManager.getKeys({ keyList: ['escape'] }).length > 0) {
      return quitPsychoJS(t('quit.escapeCompleted'), true);
    }
    let keys = instrKey.getKeys({ waitRelease: false });

    if (window._touchJustStarted && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: instrKey.clock.getTime(), duration: 0 }]);
      window._touchJustStarted = false;
    }
    if (window._mouseJustClicked && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: instrKey.clock.getTime(), duration: 0 }]);
      window._mouseJustClicked = false;
    }

    if (keys.length > 0) return Scheduler.Event.NEXT;
    return Scheduler.Event.FLIP_REPEAT;
  }
}
function instructionsRoutineEnd() {
  return async function () {
    instrText.setAutoDraw(false);
    instrKey.stop();
    return Scheduler.Event.NEXT;
  }
}

function generateBlock(numGo, numNoGo, maxConsecutiveNoGo) {
  let seq = [];
  while (true) {
    seq = [];
    let go = numGo, nogo = numNoGo;
    for (let i = 0; i < numGo + numNoGo; i++) {
      if (go === 0) { seq.push('nogo'); nogo--; }
      else if (nogo === 0) { seq.push('go'); go--; }
      else {
        if (Math.random() < go / (go + nogo)) { seq.push('go'); go--; }
        else { seq.push('nogo'); nogo--; }
      }
    }
    let maxCons = 0, currentCons = 0;
    for (let cond of seq) {
      if (cond === 'nogo') { currentCons++; if (currentCons > maxCons) maxCons = currentCons; }
      else currentCons = 0;
    }
    if (maxCons <= maxConsecutiveNoGo) break;
  }
  return seq.map(cond => ({ condition: cond, soa: 2.3 }));
}

let trainingLoop;
function trainingLoopBegin(scheduler) {
  return async function () {
    let trialsArr = generateBlock(5, 5, 3);
    trainingLoop = new TrialHandler({ psychoJS, nReps: 1, method: TrialHandler.Method.SEQUENTIAL, trialList: trialsArr, name: 'trainingLoop' });
    psychoJS.experiment.addLoop(trainingLoop);
    for (const trial of trainingLoop) {
      let snapshot = trainingLoop.getSnapshot();
      scheduler.add(importConditions(snapshot));
      scheduler.add(trialRoutineBegin(snapshot, true));
      scheduler.add(trialRoutineEachFrame(true));
      scheduler.add(trialRoutineEnd(snapshot, true));
      scheduler.add(feedbackRoutineBegin(snapshot));
      scheduler.add(feedbackRoutineEachFrame());
      scheduler.add(feedbackRoutineEnd(snapshot));
      scheduler.add(loopEndIteration(scheduler, snapshot));
    }
    return Scheduler.Event.NEXT;
  }
}
async function trainingLoopEnd() {
  if (trainingLoop) psychoJS.experiment.removeLoop(trainingLoop);
  return Scheduler.Event.NEXT;
}

function postTrainingRoutineBegin() {
  return async function () {
    postTrainingKey.keys = undefined; postTrainingKey.clearEvents(); postTrainingKey.start();
    postTrainingText.setAutoDraw(true);
    window._touchJustStarted = false;
    window._mouseJustClicked = false;
    return Scheduler.Event.NEXT;
  }
}
function postTrainingRoutineEachFrame() {
  return async function () {
    if (psychoJS.experiment.experimentEnded || psychoJS.eventManager.getKeys({ keyList: ['escape'] }).length > 0) {
      return quitPsychoJS(t('quit.escapeCompleted'), true);
    }
    let keys = postTrainingKey.getKeys({ waitRelease: false });
    if (window._touchJustStarted && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: postTrainingKey.clock.getTime(), duration: 0 }]);
      window._touchJustStarted = false;
    }
    if (window._mouseJustClicked && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: postTrainingKey.clock.getTime(), duration: 0 }]);
      window._mouseJustClicked = false;
    }
    if (keys.length > 0) return Scheduler.Event.NEXT;
    return Scheduler.Event.FLIP_REPEAT;
  }
}
function postTrainingRoutineEnd() {
  return async function () {
    postTrainingText.setAutoDraw(false);
    postTrainingKey.stop();
    return Scheduler.Event.NEXT;
  }
}

let blocksLoop, testLoop;
function blocksLoopBegin(scheduler) {
  return async function () {
    blocksLoop = new TrialHandler({ psychoJS, nReps: 1, method: TrialHandler.Method.SEQUENTIAL, trialList: [1, 2], name: 'blocksLoop' });
    psychoJS.experiment.addLoop(blocksLoop);
    for (const block of blocksLoop) {
      let bSnap = blocksLoop.getSnapshot();
      const testScheduler = new Scheduler(psychoJS);
      scheduler.add(testLoopBegin(bSnap, testScheduler));
      scheduler.add(testScheduler);
      scheduler.add(testLoopEnd);
      scheduler.add(breakRoutineBegin(bSnap));
      scheduler.add(breakRoutineEachFrame());
      scheduler.add(breakRoutineEnd());
      scheduler.add(loopEndIteration(scheduler, bSnap));
    }
    return Scheduler.Event.NEXT;
  }
}
function testLoopBegin(bSnap, testScheduler) {
  return async function () {
    window.blockIndex = (typeof bSnap.thisN === 'number') ? (bSnap.thisN + 1) : 1;
    let trialsArr = generateBlock(40, 10, 3);
    testLoop = new TrialHandler({ psychoJS, nReps: 1, method: TrialHandler.Method.SEQUENTIAL, trialList: trialsArr, name: 'testLoop' });
    psychoJS.experiment.addLoop(testLoop);
    for (const trial of testLoop) {
      let snapshot = testLoop.getSnapshot();
      testScheduler.add(importConditions(snapshot));
      testScheduler.add(trialRoutineBegin(snapshot, false));
      testScheduler.add(trialRoutineEachFrame(false));
      testScheduler.add(trialRoutineEnd(snapshot, false));
      testScheduler.add(loopEndIteration(testScheduler, snapshot));
    }
    return Scheduler.Event.NEXT;
  }
}
async function testLoopEnd() {
  if (testLoop) psychoJS.experiment.removeLoop(testLoop);
  return Scheduler.Event.NEXT;
}
async function blocksLoopEnd() {
  if (blocksLoop) psychoJS.experiment.removeLoop(blocksLoop);
  return Scheduler.Event.NEXT;
}

function importConditions(snapshot) {
  return async function () {
    window.currentTrial = snapshot;
    return Scheduler.Event.NEXT;
  }
}
function loopEndIteration(scheduler, snapshot) {
  return async function () {
    psychoJS.experiment.nextEntry(snapshot);
    return Scheduler.Event.NEXT;
  }
}

function trialRoutineBegin(snapshot, isTraining) {
  return async function () {
    window.trialClockArmed = false;
    trialKey.clearEvents();
    psychoJS.window.callOnFlip(function () {
      trialKey.clock.reset();
      trialKey.start();
      trialKey.clearEvents();
      window.trialClockArmed = true;
    });
    trialKey.keys = undefined; trialKey.rt = undefined;
    let isGo = (window.currentTrial.condition === 'go');
    window.trialCondition = window.currentTrial.condition;
    window.trialResponded = false;
    window.responseModality = null;
    window.responseKey = null;
    window.lateResponded = false;
    window.lateRt = null;
    window.lateModality = null;
    window._touchJustStarted = false;
    window._mouseJustClicked = false;
    window.trialOnset = globalClock.getTime();
    window.stimulusOnset = null;
    window.trialNumber = (typeof snapshot.thisN === 'number') ? (snapshot.thisN + 1) : 0;

    let activeStim = isGo ? goStim : nogoStim;
    let inactiveStim = isGo ? nogoStim : goStim;
    inactiveStim.setAutoDraw(false);
    inactiveStim.status = PsychoJS.Status.FINISHED;
    activeStim.status = PsychoJS.Status.NOT_STARTED;
    window.activeStim = activeStim;

    trialClock.reset();
    return Scheduler.Event.NEXT;
  }
}
function trialRoutineEachFrame(isTraining) {
  return async function () {
    if (psychoJS.experiment.experimentEnded || psychoJS.eventManager.getKeys({ keyList: ['escape'] }).length > 0) {
      return quitPsychoJS(t('quit.escapeCompleted'), true);
    }
    let tTrial = trialClock.getTime();

    if (tTrial >= 0 && window.activeStim.status === PsychoJS.Status.NOT_STARTED) {
      window.stimulusOnset = globalClock.getTime();
      window.activeStim.setAutoDraw(true);
      window.activeStim.status = PsychoJS.Status.STARTED;
    }
    if (tTrial >= 0.5 && window.activeStim.status === PsychoJS.Status.STARTED) {
      window.activeStim.setAutoDraw(false);
      window.activeStim.status = PsychoJS.Status.FINISHED;
    }

    if (window.trialClockArmed && tTrial <= 2.0 && !window.trialResponded) {
      let keys = trialKey.getKeys({ keyList: RESPONSE_KEYS, waitRelease: false });

      if (window._touchJustStarted && window._touchCanvas) {
        keys = keys.concat([{ name: 'touch', rt: trialKey.clock.getTime(), duration: 0 }]);
        window._touchJustStarted = false;
        window._touchPsychoX = null;
        window._touchPsychoY = null;
      }
      if (window._mouseJustClicked && window._touchCanvas) {
        keys = keys.concat([{ name: 'mouse', rt: trialKey.clock.getTime(), duration: 0 }]);
        window._mouseJustClicked = false;
      }

      if (keys.length > 0) {
        trialKey.keys = keys[0].name;
        trialKey.rt = keys[0].rt;
        window.responseKey = keys[0].name;
        window.trialResponded = true;
        if (keys[0].name === 'touch') window.responseModality = 'touch';
        else if (keys[0].name === 'mouse') window.responseModality = 'mouse';
        else window.responseModality = 'keyboard';
      }
    }

    if (window.trialClockArmed && tTrial > 2.0 && tTrial <= 2.3 && !window.trialResponded && !window.lateResponded) {
      let lateKeys = trialKey.getKeys({ keyList: RESPONSE_KEYS, waitRelease: false });

      if (window._touchJustStarted && window._touchCanvas) {
        lateKeys = lateKeys.concat([{ name: 'touch', rt: trialKey.clock.getTime(), duration: 0 }]);
        window._touchJustStarted = false;
        window._touchPsychoX = null;
        window._touchPsychoY = null;
      }
      if (window._mouseJustClicked && window._touchCanvas) {
        lateKeys = lateKeys.concat([{ name: 'mouse', rt: trialKey.clock.getTime(), duration: 0 }]);
        window._mouseJustClicked = false;
      }

      if (lateKeys.length > 0) {
        window.lateResponded = true;
        window.lateRt = lateKeys[0].rt;
        if (lateKeys[0].name === 'touch') window.lateModality = 'touch';
        else if (lateKeys[0].name === 'mouse') window.lateModality = 'mouse';
        else window.lateModality = 'keyboard';
      }
    }

    if (tTrial >= 2.3) {
      return Scheduler.Event.NEXT;
    }
    return Scheduler.Event.FLIP_REPEAT;
  }
}
function trialRoutineEnd(snapshot, isTraining) {
  return async function () {
    if (window.activeStim && typeof window.activeStim.setAutoDraw === 'function') {
      window.activeStim.setAutoDraw(false);
    }
    trialKey.stop();

    let pressed = window.trialResponded;
    let rt = trialKey.rt;
    let anticipatory = pressed && (typeof rt === 'number') && rt < 0.150;

    let isGo = (window.trialCondition === 'go');
    let wasCorrect = false;
    if (isGo) {
      if (pressed) wasCorrect = true;
    } else {
      if (!pressed) wasCorrect = true;
    }

    window.lastCorrect = wasCorrect;
    window.lastAnticipatory = anticipatory;

    if (!isTraining) {
      window.nousData.push({
        participant: expInfo['participant'],
        block: window.blockIndex,
        trial: window.trialNumber,
        trialGlobal: (window.blockIndex - 1) * 50 + window.trialNumber,
        condition: window.trialCondition,
        shape: isGo ? 'square' : 'triangle',
        stimulusOnset: window.stimulusOnset,
        pressed: pressed,
        responseModality: window.responseModality,
        responseKey: window.responseKey,
        rt: rt,
        rt_ms: (typeof rt === 'number') ? Math.round(rt * 1000) : null,
        anticipatory: anticipatory,
        latePressed: window.lateResponded,
        lateRt: window.lateRt,
        lateRtMs: (typeof window.lateRt === 'number') ? Math.round(window.lateRt * 1000) : null,
        lateModality: window.lateModality,
        wasCorrect: wasCorrect
      });
    }

    psychoJS.experiment.addData('condition', window.trialCondition);
    psychoJS.experiment.addData('shape', isGo ? 'square' : 'triangle');
    psychoJS.experiment.addData('pressed', pressed);
    psychoJS.experiment.addData('response_modality', window.responseModality);
    psychoJS.experiment.addData('response_key', window.responseKey);
    psychoJS.experiment.addData('rt', rt);
    psychoJS.experiment.addData('anticipatory', anticipatory);
    psychoJS.experiment.addData('latePressed', window.lateResponded);
    psychoJS.experiment.addData('lateRt', window.lateRt);
    psychoJS.experiment.addData('wasCorrect', wasCorrect);

    return Scheduler.Event.NEXT;
  }
}

function feedbackRoutineBegin(snapshot) {
  return async function () {
    if (window.lastCorrect) {
      feedbackText.setText(t('feedback.correct'));
      feedbackText.setColor(new util.Color('green'));
    } else {
      feedbackText.setText(t('feedback.wrong'));
      feedbackText.setColor(new util.Color('red'));
    }
    feedbackText.setAutoDraw(true);
    feedbackClock.reset();
    return Scheduler.Event.NEXT;
  }
}
function feedbackRoutineEachFrame() {
  return async function () {
    if (psychoJS.experiment.experimentEnded || psychoJS.eventManager.getKeys({ keyList: ['escape'] }).length > 0) {
      return quitPsychoJS(t('quit.escapeCompleted'), true);
    }
    if (feedbackClock.getTime() >= 0.5) return Scheduler.Event.NEXT;
    return Scheduler.Event.FLIP_REPEAT;
  }
}
function feedbackRoutineEnd(snapshot) {
  return async function () {
    feedbackText.setAutoDraw(false);
    return Scheduler.Event.NEXT;
  }
}

function breakRoutineBegin(snapshot) {
  return async function () {
    if (blocksLoop.thisN === 1) return Scheduler.Event.NEXT;
    breakKey.keys = undefined; breakKey.clearEvents(); breakKey.start();
    breakText.setAutoDraw(true);
    window._touchJustStarted = false;
    window._mouseJustClicked = false;
    return Scheduler.Event.NEXT;
  }
}
function breakRoutineEachFrame() {
  return async function () {
    if (psychoJS.experiment.experimentEnded || psychoJS.eventManager.getKeys({ keyList: ['escape'] }).length > 0) {
      return quitPsychoJS(t('quit.escapeCompleted'), true);
    }
    if (blocksLoop.thisN === 1) return Scheduler.Event.NEXT;
    let keys = breakKey.getKeys({ waitRelease: false });

    if (window._touchJustStarted && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: breakKey.clock.getTime(), duration: 0 }]);
      window._touchJustStarted = false;
    }
    if (window._mouseJustClicked && window._touchCanvas) {
      keys = keys.concat([{ name: 'space', rt: breakKey.clock.getTime(), duration: 0 }]);
      window._mouseJustClicked = false;
    }

    if (keys.length > 0) return Scheduler.Event.NEXT;
    return Scheduler.Event.FLIP_REPEAT;
  }
}
function breakRoutineEnd() {
  return async function () {
    if (blocksLoop.thisN !== 1) {
      breakText.setAutoDraw(false);
      breakKey.stop();
    }
    return Scheduler.Event.NEXT;
  }
}

async function quitPsychoJS(message, isCompleted) {
  if (typeof window.electronTest !== 'undefined' && isCompleted) {
    let goTrials = 0, nogoTrials = 0;
    let hits = 0, misses = 0, cr = 0, fa = 0;
    let anticipatoryCount = 0;
    let keyboardResponses = 0, arrowResponses = 0, mouseResponses = 0, touchResponses = 0;
    let noResponseCount = 0;
    let lateResponseCount = 0;
    let sumHitRT = 0, countHitRT = 0;
    let sumFaRT = 0, countFaRT = 0;

    const ARROW_KEYS = ['left', 'right', 'up', 'down'];
    for (let t of window.nousData) {
      if (t.anticipatory) anticipatoryCount++;
      if (t.pressed) {
        if (t.responseModality === 'mouse') mouseResponses++;
        else if (t.responseModality === 'touch') touchResponses++;
        else if (ARROW_KEYS.indexOf(t.responseKey) >= 0) arrowResponses++;
        else keyboardResponses++;
      }
      if (!t.pressed) noResponseCount++;
      if (t.latePressed) lateResponseCount++;
      if (t.condition === 'go') {
        goTrials++;
        if (t.pressed) {
          hits++;
          if (!t.anticipatory && typeof t.rt === 'number') { sumHitRT += t.rt * 1000; countHitRT++; }
        } else {
          misses++;
        }
      } else {
        nogoTrials++;
        if (t.pressed) {
          fa++;
          if (!t.anticipatory && typeof t.rt === 'number') { sumFaRT += t.rt * 1000; countFaRT++; }
        } else {
          cr++;
        }
      }
    }

    let HR = hits / (goTrials || 1);
    let FAR = fa / (nogoTrials || 1);

    let HR_adj = HR; let FAR_adj = FAR;
    if (HR_adj === 1) HR_adj = 1 - 1 / (2 * (goTrials || 1));
    if (HR_adj === 0) HR_adj = 1 / (2 * (goTrials || 1));
    if (FAR_adj === 1) FAR_adj = 1 - 1 / (2 * (nogoTrials || 1));
    if (FAR_adj === 0) FAR_adj = 1 / (2 * (nogoTrials || 1));

    function pNorm(p) {
      let t = Math.sqrt(-2.0 * Math.log(Math.min(Math.max(p, 0.00001), 0.99999)));
      let num = 2.515517 + 0.802853 * t + 0.010328 * t * t;
      let den = 1.0 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t;
      let z = t - num / den;
      return p > 0.5 ? z : -z;
    }

    let dPrime = (pNorm(HR_adj) - pNorm(FAR_adj)).toFixed(2);
    let avgHitRT = countHitRT > 0 ? Math.round(sumHitRT / countHitRT) : 0;
    let avgFaRT = countFaRT > 0 ? Math.round(sumFaRT / countFaRT) : 0;

    let totalCorrect = hits + cr;
    let totalTrials = goTrials + nogoTrials;
    let accuracy = totalTrials > 0 ? Math.round((totalCorrect / totalTrials) * 100) : 0;

    let payload = {
      testId: "GoNoGo_Figury",
      subjectId: expInfo['participant'],
      session: expInfo['session'],
      timestamp: new Date().toISOString(),
      ilosc_poprawnych_nacisniec: hits,
      ilosc_blednych_nacisniec: fa,
      ogolna_ilosc_nacisniec: hits + fa,
      sredni_czas_reakcji: avgHitRT,
      score: t('score', {
        hits, go: goTrials, fa, nogo: nogoTrials, accuracy, d: dPrime, rtHits: avgHitRT, rtFa: avgFaRT,
      }),
      statystyki: {
        go_trials: goTrials,
        nogo_trials: nogoTrials,
        hits: hits,
        misses: misses,
        false_alarms: fa,
        correct_rejections: cr,
        anticipatory_reactions: anticipatoryCount,
        no_response: noResponseCount,
        late_responses: lateResponseCount,
        responses_keyboard: keyboardResponses,
        responses_arrows: arrowResponses,
        responses_mouse: mouseResponses,
        responses_touch: touchResponses,
        d_prime: parseFloat(dPrime),
        avg_hit_rt_ms: avgHitRT,
        avg_fa_rt_ms: avgFaRT,
        accuracy_percent: accuracy
      },
      wyniki: window.nousData
    };

    console.log("Wysylanie do Nous...", payload);
    window.electronTest.sendResults(payload);
  } else if (typeof window.electronTest !== 'undefined') {
    window.electronTest.close();
  }

  psychoJS.window.close();
  psychoJS.quit({ message, isCompleted });
  return Scheduler.Event.QUIT;
}