import { describe, expect, it } from 'vitest';
import { checkCountry, checkVatId, maskDetail, optionInput, vatIdFlagReason } from '../../src/domain';
import { initialState, reducer } from '../../src/app/state';

describe('options that need a value', () => {
  it('knows which options need one', () => {
    expect(optionInput('malformed_vat_id', 'enter')).toEqual({ kind: 'vatId' });
    expect(optionInput('malformed_vat_id', 'ask_customer')).toEqual({ kind: 'email' });
    expect(optionInput('missing_country', 'other')).toEqual({ kind: 'country' });
    expect(optionInput('missing_country', 'DE')).toBeNull();
    expect(optionInput('overpayment', 'refund')).toBeNull();
  });

  it('checks a VAT id against the format of the country', () => {
    expect(checkVatId('DE123456789', 'DE')).toEqual({ valid: true, value: 'DE123456789' });
    expect(checkVatId('de 123 456 789', 'DE')).toEqual({ valid: true, value: 'DE123456789' });
    expect(checkVatId('123456789', 'DE')).toEqual({ valid: true, value: 'DE123456789' });
    expect(checkVatId('', 'DE')).toMatchObject({ valid: false, problem: { key: 'vatid.problem.empty' } });
    expect(checkVatId('DE12345', 'DE')).toMatchObject({ valid: false, problem: { key: 'vatid.problem.digits', params: { actual: 5, expected: 9 } } });
    expect(checkVatId('FR12345678901', 'DE')).toMatchObject({ valid: false, problem: { key: 'vatid.problem.prefix' } });
    expect(checkVatId('FR12345678901', 'FR')).toEqual({ valid: true, value: 'FR12345678901' });
    expect(checkVatId('n/a', 'FR')).toMatchObject({ valid: false, problem: { key: 'vatid.problem.notAnId' } });
    expect(checkVatId('DE123456789', null)).toMatchObject({ valid: false, problem: { key: 'vatid.problem.noFormat' } });
  });

  it('explains why a stored id is flagged, and says nothing about a good one', () => {
    expect(vatIdFlagReason('DE12345', 'DE')).toMatchObject({ key: 'vatid.problem.digits' });
    expect(vatIdFlagReason('DE123456789', 'DE')).toBeNull();
  });

  it('checks a country code and masks contact details', () => {
    expect(checkCountry(' nl ')).toEqual({ valid: true, value: 'NL' });
    expect(checkCountry('NLD')).toEqual({ valid: false });
    expect(maskDetail('email', 'anna@example.com')).toBe('a••••@example.com');
    expect(maskDetail('iban', 'DE89370400440532013000')).not.toContain('0532');
    expect(maskDetail('contact', 'Anna Berg')).toBe('A•••• B••••');
  });
});

describe('the store keeps the entered value and the asked-customer state', () => {
  const state = { ...initialState(), role: 'finance_lead' };
  it('stores a value with the decision and undo removes it', () => {
    const next = reducer(state, { type: 'decide', decisionIds: ['D1'], option: 'enter', at: 't', value: 'DE123456789' });
    expect(next.decisions.D1.value).toBe('DE123456789');
    expect(reducer(next, { type: 'undo', decisionIds: ['D1'] }).decisions.D1).toBeUndefined();
  });
  it('an e-mail keeps the question open, and a later answer clears the waiting state', () => {
    const asked = reducer(state, { type: 'ask', decisionIds: ['D1'], at: 't', to: 'x@y.z', subject: 's', body: 'b' });
    expect(asked.waiting.D1.to).toBe('x@y.z');
    expect(asked.decisions.D1).toBeUndefined();
    const answered = reducer(asked, { type: 'decide', decisionIds: ['D1'], option: 'enter', at: 't2', value: 'DE123456789' });
    expect(answered.waiting.D1).toBeUndefined();
    expect(reducer(asked, { type: 'unask', decisionIds: ['D1'] }).waiting).toEqual({});
  });
});
