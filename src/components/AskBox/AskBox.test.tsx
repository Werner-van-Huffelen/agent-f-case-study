// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AskBox } from './AskBox';

afterEach(cleanup);

const chips = [
  { key: '1', label: 'Why is VAT first?' },
  { key: '2', label: 'What changed after my last answer?' },
];

const setup = (props = {}) => {
  const onSend = vi.fn();
  render(<AskBox label="Ask the guide" sendLabel="Send" onSend={onSend} suggestions={chips} suggestionsLabel="Suggestions" {...props} />);
  return { onSend, field: screen.getByRole('textbox', { name: 'Ask the guide' }) as HTMLTextAreaElement };
};

describe('AskBox', () => {
  it('has a labelled field and a send button that is disabled while empty', () => {
    const { field } = setup();
    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(field, { target: { value: '   ' } });
    expect(send.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'Hello' } });
    expect(send.disabled).toBe(false);
  });

  it('sends on Enter and clears the field', () => {
    const { onSend, field } = setup();
    fireEvent.change(field, { target: { value: ' Why is VAT first? ' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Why is VAT first?');
    expect(field.value).toBe('');
  });

  it('does not send on Shift+Enter', () => {
    const { onSend, field } = setup();
    fireEvent.change(field, { target: { value: 'line' } });
    const notPrevented = fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    expect(notPrevented).toBe(true); // the browser may add the new line
  });

  it('does not send an empty field on Enter', () => {
    const { onSend, field } = setup();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends with the button', () => {
    const { onSend, field } = setup();
    fireEvent.change(field, { target: { value: 'Hi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith('Hi');
  });

  it('fills the field from a chip by default', () => {
    const { onSend, field } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Why is VAT first?' }));
    expect(field.value).toBe('Why is VAT first?');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends straight away from a chip in send mode', () => {
    const { onSend } = setup({ suggestionMode: 'send' });
    fireEvent.click(screen.getByRole('button', { name: 'Why is VAT first?' }));
    expect(onSend).toHaveBeenCalledWith('Why is VAT first?');
  });

  it('names the suggestions group', () => {
    setup();
    expect(screen.getByRole('list', { name: 'Suggestions' })).toBeTruthy();
  });
});
