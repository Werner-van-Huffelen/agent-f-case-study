// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { InputField } from './InputField';
import { TextareaField } from './TextareaField';

afterEach(cleanup);

describe('InputField label', () => {
  it('names the input, so it is found by its label and the label points at it', () => {
    render(<InputField label="Company name" />);
    const input = screen.getByLabelText('Company name');
    expect(input.tagName).toBe('INPUT');
    const label = screen.getByText('Company name') as HTMLLabelElement;
    expect(label.htmlFor).toBe(input.id);
    expect(input.id).not.toBe('');
  });

  it('gives two fields two different ids, and keeps an id the caller passes', () => {
    render(
      <>
        <InputField label="First" />
        <InputField label="Second" />
        <InputField label="Third" id="mine" />
      </>,
    );
    const first = screen.getByLabelText('First');
    const second = screen.getByLabelText('Second');
    expect(first.id).toBeTruthy();
    expect(first.id).not.toBe(second.id);
    expect(screen.getByLabelText('Third').id).toBe('mine');
  });

  it('has no label to link when there is no label', () => {
    const { container } = render(<InputField aria-label="Search" />);
    expect(container.querySelector('label')).toBeNull();
    expect(screen.getByLabelText('Search')).toBeTruthy();
  });
});

describe('TextareaField label', () => {
  it('names the textarea too', () => {
    render(<TextareaField label="Note" />);
    expect(screen.getByLabelText('Note').tagName).toBe('TEXTAREA');
  });
});
