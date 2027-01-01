import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type KeyboardEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import '@/testing/i18n';
import { ChoiceMenu } from './choice-menu';
import { SearchField } from './search-field';

function Search({ start = '' }: { start?: string }) {
  const [value, setValue] = useState(start);
  return <SearchField label="Search" value={value} onChange={setValue} />;
}

const OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
] as const;

function Menu({ onChange }: { onChange: (value: string) => void }) {
  return (
    <>
      <ChoiceMenu label="Status" value="open" options={OPTIONS} onChange={onChange} />
      <p>outside</p>
    </>
  );
}

describe('SearchField', () => {
  it('offers to clear only when something is typed, and keeps the cursor in the field', async () => {
    const user = userEvent.setup();
    render(<Search />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    const field = screen.getByRole('searchbox', { name: 'Search' });
    await user.type(field, 'rust');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('clears with Escape, and lets Escape through when it is already empty', async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <Search start="x" />
      </div>,
    );
    const field = screen.getByRole('searchbox');
    await user.click(field);
    await user.keyboard('{Escape}');
    expect(field).toHaveValue('');
    expect(outer).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalledTimes(1);
  });
});

describe('SearchField as a combobox', () => {
  it('names the list and the active option, and lets its own keys come first', async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn((event: KeyboardEvent) => event.preventDefault());
    const onChange = vi.fn();
    render(
      <SearchField
        label="Search"
        value="x"
        onChange={onChange}
        combobox={{ expanded: true, listId: 'list', activeId: 'one', onKeyDown }}
      />,
    );
    const box = screen.getByRole('combobox', { name: 'Search' });
    expect(box).toHaveAttribute('aria-expanded', 'true');
    expect(box).toHaveAttribute('aria-controls', 'list');
    expect(box).toHaveAttribute('aria-activedescendant', 'one');
    await user.click(box);
    await user.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('ChoiceMenu', () => {
  it('names the choice, marks it in the list and reports a new one', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Menu onChange={onChange} />);
    const button = screen.getByRole('button', { name: 'Status: Open' });
    await user.click(button);
    expect(screen.getByRole('menuitemradio', { checked: true })).toHaveTextContent('Open');
    await user.click(screen.getByRole('menuitemradio', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('done');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });

  it('works with the keyboard: arrows wrap, Home and End jump, Enter chooses', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Menu onChange={onChange} />);
    screen.getByRole('button').focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Open' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitemradio', { name: 'Done' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'All' })).toHaveFocus();
    await user.keyboard('{ArrowUp}{Home}{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('all');
  });

  it('changes nothing on Escape, a click outside or choosing the same again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Menu onChange={onChange} />);
    const button = screen.getByRole('button');
    const closed = () => waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await user.click(button);
    await user.keyboard('{Escape}');
    await closed();
    expect(button).toHaveFocus();
    await user.click(button);
    await user.click(screen.getByText('outside'));
    await closed();
    await user.click(button);
    await user.click(screen.getByRole('menuitemradio', { name: 'Open' }));
    await closed();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('as a pill shows only the choice, and still says what it is about', () => {
    render(<ChoiceMenu pill label="Status" value="open" options={OPTIONS} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Status: Open' })).toHaveTextContent(/^Open$/);
  });
});
