import React, {lazy, Suspense, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Theme} from '@astryxdesign/core/theme';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {examwhenTheme} from './examwhen.js';
import {useThemeChoice} from './app-theme.js';
import ThemeChoice from './theme-choice.jsx';
import {BRANCHES, PICKER_UNIVERSITIES, universityNames, pickerUrl, pickerBreadcrumbs, pickerContext, semesterPickerContext, applicableSchedules, ktuSchemePicker, examModeLabels} from './selection.mjs';
import {taglines} from './homepage.mjs';
import {vtuPickerContext} from './vtu-picker.mjs';
import './examwhen.css';
import './landing.css';

const vtuBranches = ['CSE','ECE','ISE','AIML','EEE','CV','ME','CSE-DS'];
const collapsedBranchCount = 8;
const validSlug = value => /^[a-z0-9-]+$/.test(value || '') ? value : undefined;
const completedUniversities = new Set((document.getElementById('published')?.dataset.completedUniversities || '').split(/\s+/).filter(Boolean));
const PickerBreadcrumbs = lazy(()=>import('./picker-breadcrumbs.jsx'));
const PickerExamTypes = lazy(()=>import('./picker-exam-types.jsx'));

function readStep() {
  const query = new URLSearchParams(location.search);
  const university = query.get('university');
  if (!PICKER_UNIVERSITIES.some(item => item.id === university)) return {};
  const scope = {university,cycle:validSlug(query.get('cycle')),mode:validSlug(query.get('mode'))};
  if (university==='ktu') scope.scheme = validSlug(query.get('scheme'));
  const semester = Number(query.get('semester'));
  if (!Number.isInteger(semester) || semester < 1 || semester > 8) return scope;
  return {...scope,semester,branch:validSlug(query.get('branch'))};
}

function usePickerData(url) {
  const [request, setRequest] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, {signal: controller.signal, cache: 'no-cache'})
      .then(response => {
        if (!response.ok) throw Error('Could not load choices');
        return response.json();
      })
      .then(data => setRequest({url, data, attempt}))
      .catch(error => {
        if (error.name !== 'AbortError') setRequest({url, error: true, attempt});
      });
    return () => controller.abort();
  }, [url, attempt]);
  const current = request?.url === url && request.attempt === attempt ? request : null;
  return {data: current?.data, error: current?.error, retry: () => setAttempt(n => n + 1)};
}

function HomeTaglines() {
  const [current, setCurrent] = useState(0);
  const [previous, setPrevious] = useState(null);
  const index = useRef(0);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let timer;

    function sync() {
      clearInterval(timer);
      setPrevious(null);
      if (!motion.matches) {
        index.current = 0;
        setCurrent(0);
      } else if (!document.hidden) {
        timer = setInterval(() => {
          setPrevious(index.current);
          index.current = (index.current + 1) % taglines.length;
          setCurrent(index.current);
        }, 5000);
      }
    }

    sync();
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return <VStack className="home-taglines" aria-hidden="true">
    {taglines.map((text, i) => <Text key={text} align="center" color="secondary" className="home-tagline"
      data-state={i === current ? previous === null ? 'still' : 'enter' : i === previous ? 'exit' : undefined}>
      {text}
    </Text>)}
  </VStack>;
}

export default function Landing() {
  const {mode:themeMode} = useThemeChoice();
  const [step, setStep] = useState(readStep);
  const {university, semester, branch} = step;
  const isVtu = university === 'vtu';
  const isKtu = university === 'ktu';
  const showsExamTypes = isVtu || isKtu;
  const base = university ? '/data/' + university : '';
  const manifest = usePickerData(base && base + '/picker.json');
  const context = isVtu ? vtuPickerContext(manifest.data,step) :
    isKtu ? semesterPickerContext(manifest.data,step,'supplementary','Supply Exams') : pickerContext(manifest.data,step);
  const {cycle,mode,semesters:validSemesters} = context;
  const scope = {university,cycle:step.cycle,mode:showsExamTypes && step.mode !== mode ? undefined : step.mode};
  const validSemester = validSemesters.includes(semester);
  const {data,error,retry} = usePickerData(validSemester ? base + '/s' + semester + '/picker.json' : '');
  const buttons = useRef(new Map());
  const options = useRef(null);
  const extraOptions = useRef(null);
  const variantSelector = useRef(null);
  const [variantPath,setVariantPath] = useState('');
  const [expandedBranches,setExpandedBranches] = useState(false);
  const focusTarget = useRef(branch ? 'variants' : university ? true : null);
  const previousStep = useRef(step);
  const isAnna = university === 'anna-university';
  const isArrearsBranchPicker = isAnna && validSemester && mode === 'registered-papers';

  useEffect(() => {
    setExpandedBranches(false);
  }, [university, semester, cycle?.id, mode]);

  useEffect(() => {
    function restore() {
      const next = readStep();
      const previous = previousStep.current;
      focusTarget.current = (next.branch ? 'variants' : next.semester ? previous.branch :
        next.university ? previous.semester && 'S' + previous.semester : previous.university) || true;
      previousStep.current = next;
      setStep(next);
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  function navigate(next, target, event, isBack = false) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    updateStep(next,target,isBack);
  }

  function updateStep(next,target,isBack = false) {
    const destination = pickerUrl(next);
    if (isBack && history.state?.pickerParent === destination) {
      history.back();
      return;
    }
    const parent = pickerUrl(step);
    focusTarget.current = target;
    previousStep.current = next;
    history.pushState({pickerParent: isBack ? null : parent}, '', destination);
    setStep(next);
  }

  const entries = Array.isArray(data) ? applicableSchedules(data,context) : [];
  const schemePicker = isKtu && validSemester ? ktuSchemePicker(entries,step.scheme,mode) : null;
  const branchScope = {...scope,scheme:schemePicker?.scheme ?? step.scheme};
  const byBranch = new Map();
  for (const entry of schemePicker?.entries ?? entries) {
    if (!byBranch.has(entry.branch)) byBranch.set(entry.branch, []);
    byBranch.get(entry.branch).push(entry);
  }
  const variants = byBranch.get(branch) || [];
  const choosingVariant = variants.length > 1;
  const chosenVariant = variants.find(option=>option.path===variantPath);
  const showRegulation = new Set(variants.map(option=>option.curriculum)).size === variants.length;
  const variantLabel = showRegulation ? (isAnna ? 'Regulation' : 'Scheme') : 'Timetable';
  const displaySemesters = (context.displaySemesters ?? validSemesters).map(value=>'S'+value);
  const branchIds = isAnna ? [...byBranch.keys()].sort((first, second) => {
    const a = byBranch.get(first)[0], b = byBranch.get(second)[0];
    return Number(a.branchLabel === a.branchName) - Number(b.branchLabel === b.branchName) ||
      a.branchLabel.localeCompare(b.branchLabel);
  }) : isVtu && mode === 'arrear' ? [...byBranch.keys()] : (isVtu ? vtuBranches : BRANCHES).map(value => value.toLowerCase());
  const choices = !university ? PICKER_UNIVERSITIES.map(item => ({
    ...item, key: item.id, next: {university: item.id}, completed: completedUniversities.has(item.id),
  })) : !validSemester ? displaySemesters.map(label => {
    const value = Number(label.slice(1));
    const unavailable = !validSemesters.includes(value);
    const completed = !unavailable && Boolean(manifest.data?.completedSemesters?.[mode]?.includes(value));
    return {key:label,label,next:{...branchScope,semester:value},unavailable,completed};
  }) :
    branchIds.map(id => {
      const options = byBranch.get(id) || [];
      return {key: id, label: isAnna || (isVtu && mode === 'arrear') ? options[0].branchLabel : id.toUpperCase(),
        href: options.length === 1 ? options[0].path + '/' : null,
        next: {...branchScope,semester,branch:id}, unavailable: !options.length,
        completed: options.length > 0 && options.every(entry => entry.completed)};
    });

  const prompt = !university ? 'Choose Your University' : !cycle ? 'Choose Your Exam Cycle' :
    !validSemester ? 'Choose Your Semester' : choosingVariant ? 'Choose Your '+(isKtu ? 'Timetable' : variantLabel) : 'Choose Your Branch';
  const trail = pickerBreadcrumbs({...branchScope,semester:validSemester ? semester : undefined,branch},
    choosingVariant ? variants[0].branchLabel : undefined);
  const loading = !!base && ((!manifest.data && !manifest.error) || (validSemester && !data && !error));
  const modes = Object.keys(cycle?.modes || {});
  const examTypes = (context.examTypes ?? modes.map(value=>({value,label:examModeLabels[value] || 'Other published exams'}))).map(option => {
    const list = cycle?.modes?.[option.value] || [];
    const done = manifest.data?.completedSemesters?.[option.value] || [];
    return {...option, completed: !option.disabled && list.length > 0 && list.every(sem => done.includes(sem))};
  });
  const schemeOptions = schemePicker?.options.map(option => {
    const matching = entries.filter(entry => entry.curriculum === option.value);
    return {...option, completed: !option.disabled && matching.length > 0 && matching.every(entry => entry.completed)};
  });
  const canExpand = isArrearsBranchPicker && choices.length > collapsedBranchCount;
  const isExpanded = canExpand && expandedBranches;
  const primaryChoices = canExpand ? choices.slice(0,collapsedBranchCount) : choices;

  useEffect(() => {
    const groups = [options.current, extraOptions.current].filter(Boolean);
    if (!groups.length) return;
    const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const cardsByGroup = new Map(groups.map(group => [group, group.querySelectorAll('.choice:not(:disabled):not([aria-disabled="true"])')]));
    let frame;
    let active = new Set();

    function clear(card) {
      card.style.removeProperty('--pull-x');
      card.style.removeProperty('--pull-y');
      card.removeAttribute('data-near');
    }

    function reset() {
      cancelAnimationFrame(frame);
      active.forEach(clear);
      active.clear();
    }

    function move(event) {
      if (!motion.matches || event.pointerType !== 'mouse') return;
      const group = event.currentTarget;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const groupRect = group.getBoundingClientRect();
        const x = event.clientX - groupRect.left;
        const y = event.clientY - groupRect.top;
        const nearby = [];
        // Read every card's untransformed position before changing any styles.
        for (const card of cardsByGroup.get(group)) {
          const halfWidth = card.offsetWidth / 2;
          const halfHeight = card.offsetHeight / 2;
          const dx = x - card.offsetLeft - halfWidth;
          const dy = y - card.offsetTop - halfHeight;
          const distance = Math.hypot(Math.max(0, Math.abs(dx) - halfWidth), Math.max(0, Math.abs(dy) - halfHeight));
          if (distance < 48) nearby.push({card, dx, dy});
        }
        const next = new Set(nearby.map(({card}) => card));
        for (const card of active) if (!next.has(card)) clear(card);
        for (const {card, dx, dy} of nearby) {
          card.setAttribute('data-near', '');
          card.style.setProperty('--pull-x', `${Math.max(-1.5, Math.min(1.5, dx * .018))}px`);
          card.style.setProperty('--pull-y', `${Math.max(-1.5, Math.min(1.5, dy * .018))}px`);
        }
        active = next;
      });
    }

    for (const group of groups) {
      group.addEventListener('pointermove', move);
      group.addEventListener('pointerleave', reset);
    }
    motion.addEventListener('change', reset);
    return () => {
      reset();
      for (const group of groups) {
        group.removeEventListener('pointermove', move);
        group.removeEventListener('pointerleave', reset);
      }
      motion.removeEventListener('change', reset);
    };
  }, [university, semester, cycle, mode, data, loading, error, isExpanded, schemePicker?.scheme]);

  useLayoutEffect(() => {
    if (!focusTarget.current || loading) return;
    if (focusTarget.current==='variants' && variantSelector.current) {
      variantSelector.current.focus();
    } else {
      const enabled = (isExpanded ? choices : primaryChoices).filter(choice => !choice.unavailable);
      const target = enabled.find(choice => choice.key === focusTarget.current) || enabled[0];
      const element = target && buttons.current.get(target.key);
      (element || document.getElementById('picker-label'))?.focus({preventScroll:true});
    }
    focusTarget.current = null;
  });

  function renderChoice(option, revealed = false) {
    return <Button key={option.key}
      ref={element => {if (element) buttons.current.set(option.key, element); else buttons.current.delete(option.key)}}
      className={option.name ? 'choice university-choice' : option.key === 'anna-university' ? 'choice anna-choice' : 'choice'}
      data-university={option.name ? option.id : undefined}
      data-revealed-branch={revealed ? '' : undefined}
      label={(option.name ? `${option.label}, ${option.name}, ${option.state}` : option.label) + (option.completed ? ', completed' : '')}
      data-completed={option.completed ? '' : undefined}
      isDisabled={option.unavailable} variant="secondary"
      href={option.href || (option.next && pickerUrl(option.next))}
      aria-current={choosingVariant && option.key===branch ? 'true' : undefined}
      onClick={option.href ? undefined : event => {
        setVariantPath('');
        navigate(option.next,option.next.branch ? 'variants' : true,event);
      }}>
      {option.name ? <VStack as="span" className="university-card" hAlign="center">
        <Text as="span" aria-hidden="true" className="university-logo"/>
        <Text className="choice-label" type="inherit">{option.label}</Text>
        <Text className="university-name" color="secondary">{option.name}</Text>
        <Text className="university-state" color="secondary">{option.state}</Text>
        {option.completed && <Text as="span" className="choice-status" aria-hidden="true">Completed</Text>}
      </VStack> : <VStack as="span" className="choice-inner" hAlign="center" gap={1}>
        <Text className="choice-label" type="inherit">{option.label}</Text>
        {option.completed && <Text as="span" className="choice-status" aria-hidden="true">Completed</Text>}
      </VStack>}
    </Button>;
  }

  const picker = <VStack as="main" className={isArrearsBranchPicker ? 'landing landing--arrears' : 'landing'}
      vAlign="center" hAlign="center">
      <VStack className="composition" gap={10} hAlign="center">
        <Heading level={1} className="wordmark" justify="center" aria-describedby={university ? undefined : 'home-description'}>ExamWhen<em>?</em></Heading>
        {!university && <Text id="home-description" className="home-description">Exam timetables for {universityNames}.</Text>}
        <HomeTaglines/>
        <VStack as="section" className="picker" gap={isArrearsBranchPicker ? 3 : 5} aria-labelledby="picker-label">
          <VStack className="picker-bar" data-has-trail={university ? '' : undefined} hAlign="center" vAlign="center" gap={1}>
            {university && <Suspense>
              <PickerBreadcrumbs items={trail} onNavigate={(next,target,event)=>navigate(next,target,event,true)}/>
            </Suspense>}
            <Text id="picker-label" tabIndex={-1} className="picker-prompt" weight="semibold">{prompt}</Text>
          </VStack>
          <VStack className="options-frame" gap={isArrearsBranchPicker ? 3 : 5} aria-busy={loading}>
            {manifest.data && (manifest.data.cycles.length>1 || !cycle) && <label className="picker-field">
              Exam cycle
              <select value={cycle?.id || ''} onChange={event=>updateStep({university,cycle:event.target.value},null)}>
                <option value="" disabled>Choose a cycle</option>
                {manifest.data.cycles.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>}
            {!validSemester && examTypes.length>0 && (showsExamTypes || modes.length>1 || !mode) &&
              <Suspense fallback={<VStack className="picker-exam-types" aria-hidden="true"/>}>
                <PickerExamTypes value={mode} options={examTypes}
                  onChange={value=>updateStep({...scope,cycle:cycle.id,mode:value},null)}/>
              </Suspense>}
            {schemeOptions?.length > 1 && !loading && !error &&
              <Suspense fallback={<VStack className="picker-exam-types" aria-hidden="true"/>}>
                <PickerExamTypes label="Scheme" value={schemePicker.scheme} options={schemeOptions}
                  onChange={scheme=>updateStep({...scope,cycle:cycle.id,mode,semester,scheme},null)}/>
              </Suspense>}
            {choosingVariant && isKtu && <HStack className="picker-variant" gap={3} wrap="wrap" hAlign="center">
              {variants.map((option,index)=><Button key={option.path} ref={index===0 ? variantSelector : undefined}
                variant="secondary" size="sm" data-completed={option.completed ? '' : undefined}
                label={option.label + (option.completed ? ' · Completed' : '')} href={option.path+'/'}/>)}
            </HStack>}
            {choosingVariant && !isKtu && <HStack className="picker-variant" gap={3} wrap="wrap" vAlign="end" hAlign="center">
              <label className="picker-field">
                {variants[0].branchLabel} · {variantLabel}
                <select ref={variantSelector} value={chosenVariant?.path || ''} onChange={event=>setVariantPath(event.target.value)}>
                  <option value="" disabled>Choose {variantLabel.toLowerCase()}</option>
                  {variants.map(option=><option key={option.path} value={option.path}>
                    {showRegulation ? variantLabel+' '+option.curriculum : option.label}
                  </option>)}
                </select>
              </label>
              <Button label="Open timetable" size="sm" variant="secondary" isDisabled={!chosenVariant}
                href={chosenVariant && chosenVariant.path+'/'}/>
            </HStack>}
            {loading ? <Text role="status">Loading choices…</Text> : manifest.error || error ?
              <Button variant="ghost" label="Retry loading choices" onClick={manifest.error ? manifest.retry : retry}/> :
              (!university || mode || (showsExamTypes && cycle)) && <HStack ref={options}
                className={`choices ${!university ? 'universities' : !validSemester ? 'semesters' :
                isAnna ? 'anna-branches' : 'branches'}`}
                role="group" aria-label={choosingVariant ? 'Choose Your Branch' : prompt}>
                {primaryChoices.map(option => renderChoice(option))}
              </HStack>}
            {canExpand && <Button className="branch-disclosure" variant="ghost" size="sm"
              label={isExpanded ? 'Show less' : 'Show more'} aria-expanded={isExpanded}
              aria-controls="anna-arrears-branches" onClick={() => setExpandedBranches(expanded => !expanded)}>
              <HStack as="span" gap={2} vAlign="center">
                <svg className="branch-disclosure-triangle" viewBox="0 0 10 8" aria-hidden="true">
                  <path d={isExpanded ? 'M0 8 5 0l5 8Z' : 'M0 0h10L5 8Z'}/>
                </svg>
                <Text type="inherit">{isExpanded ? 'Show less' : 'Show more'}</Text>
              </HStack>
            </Button>}
            <HStack className="selection-receipt" gap={2} vAlign="center" hAlign="center" wrap="wrap">
              {isAnna && <Text type="supporting">Affiliated non-autonomous colleges · B.E. / B.Tech.</Text>}
              {isAnna && cycle && <Text type="supporting">{cycle.label}</Text>}
            </HStack>
          </VStack>
          {canExpand && <HStack as="section" id="anna-arrears-branches" ref={extraOptions}
            className="choices anna-branches arrears-extra" aria-label="More branches" hidden={!isExpanded}>
            {isExpanded && choices.slice(collapsedBranchCount).map(option => renderChoice(option, true))}
          </HStack>}
        </VStack>
      </VStack>
    </VStack>;

  return <Theme theme={examwhenTheme} mode={themeMode}>
    <VStack className="home-shell">
      <ThemeChoice mode={themeMode} floating/>
      {picker}
    </VStack>
  </Theme>;
}
