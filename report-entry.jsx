import React, {useEffect, useRef, useState} from 'react';
import {Theme} from '@astryxdesign/core/theme';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {VStack} from '@astryxdesign/core/VStack';
import {useThemeChoice} from './app-theme.js';
import ThemeChoice from './theme-choice.jsx';
import {examwhenTheme} from './examwhen.js';
import {mountEnhanced} from './enhancement.jsx';
import {reportEndpoint, reportSubject, reportMessageLimit, reportPrivacyNote, reportFailure, sendReport} from './report.mjs';
import './examwhen.css';
import './report.css';

const statusFor = message => message ? {type:'error', message} : undefined;

function Report() {
  const {mode} = useThemeChoice();
  const [values,setValues] = useState({email:'',message:''});
  const [fields,setFields] = useState({});
  const [status,setStatus] = useState('');
  const [pending,setPending] = useState(false);
  const [sent,setSent] = useState(false);
  const submitting = useRef(false);
  const focusTarget = useRef(null);
  const email = useRef(null);
  const message = useRef(null);
  const confirmation = useRef(null);

  useEffect(()=>{
    if (focusTarget.current) {
      const focus = {email,message,confirmation}[focusTarget.current];
      focus.current?.focus();
      focusTarget.current = null;
    }
  });

  function update(field, value) {
    setValues(current=>({...current,[field]:value}));
    setFields(current=>({...current,[field]:undefined}));
    setStatus('');
  }

  function showErrors(errors) {
    focusTarget.current = Object.keys(errors)[0] || null;
    setFields(errors);
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || sent) return;

    const form = new FormData(event.currentTarget);
    const errors = {};
    if (!String(form.get('email') || '').trim()) errors.email = 'Enter your email address.';
    else if (email.current.validity.typeMismatch) errors.email = 'Enter a valid email address.';
    const description = String(form.get('message') || '').trim();
    if (!description) errors.message = 'Tell me what went wrong.';
    else if (description.length>reportMessageLimit) errors.message = `Use ${reportMessageLimit.toLocaleString('en')} characters or fewer.`;
    if (Object.keys(errors).length) {
      showErrors(errors);
      setStatus('');
      return;
    }

    submitting.current = true;
    setFields({});
    setStatus('');
    setPending(true);
    try {
      const result = await sendReport(form, location.search);
      if (result.sent) {
        setValues({email:'',message:''});
        focusTarget.current = 'confirmation';
        setSent(true);
      } else {
        showErrors(result.fields);
        setStatus(result.message);
      }
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError';
      setStatus(reportFailure + (timedOut ? ' The connection timed out.' : ' Check your connection and try again.'));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return <Theme theme={examwhenTheme} mode={mode}>
    <VStack as="main" className="report-page">
      <ThemeChoice mode={mode} floating/>
      <VStack className="report-shell" gap={5}>
        <VStack as="header" gap={4}>
          <nav aria-label="Site navigation">
            <Link href="/" isStandalone aria-label="ExamWhen? home" className="report-home">
              <Icon icon="chevronLeft" size="sm" aria-hidden="true"/>ExamWhen<em>?</em>
            </Link>
          </nav>
          <VStack gap={1}>
            <Heading level={1} className="report-heading">Report an issue</Heading>
            <Text color="secondary">Something wrong? Let me know.</Text>
          </VStack>
        </VStack>
        {sent ? <VStack as="section" className="report-success" gap={3} aria-labelledby="report-success">
          <Icon icon="check" size="lg" className="report-check" aria-hidden="true"/>
          <Heading ref={confirmation} level={2} id="report-success" tabIndex={-1}>Report sent.</Heading>
          <Text color="secondary">Thanks for helping improve ExamWhen?!</Text>
          <Button label="Send another report" variant="ghost" onClick={()=>{
            focusTarget.current = 'email';
            setSent(false);
          }}/>
        </VStack> : <VStack as="form" action={reportEndpoint} method="POST" noValidate onSubmit={submit} gap={4}>
          <TextInput ref={email} id="report-email" htmlName="email" label="Your email"
            type="email" autoComplete="email" placeholder="you@example.com" isRequired required
            size="lg" width="100%" value={values.email} isReadOnly={pending} controlClassName="report-field"
            status={statusFor(fields.email)} onChange={value=>update('email',value)}/>
          <TextArea ref={message} id="report-message" htmlName="message" label="What's the issue?"
            placeholder="Tell me what went wrong..." rows={6} htmlMaxLength={reportMessageLimit} isRequired required
            size="lg" width="100%" value={values.message} isReadOnly={pending} controlClassName="report-field"
            status={statusFor(fields.message)} onChange={value=>update('message',value)}/>
          <input name="subject" type="hidden" value={reportSubject}/>
          <input name="_gotcha" type="text" hidden tabIndex={-1} autoComplete="off"/>
          <Button type="submit" variant="primary" size="lg" className="report-submit"
            label={pending ? 'Sending...' : 'Submit report'} isDisabled={pending}/>
          <Text role="status" type="supporting" className="report-status">{pending ? 'Sending report…' : status}</Text>
        </VStack>}
        <Text as="p" type="supporting" color="secondary" className="report-privacy">
          {reportPrivacyNote} <Link href="/privacy/" isStandalone>Privacy</Link>
        </Text>
      </VStack>
    </VStack>
  </Theme>;
}

export function mount(options) {
  mountEnhanced(options, <Report/>);
}
