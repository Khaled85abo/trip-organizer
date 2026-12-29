import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '@/components/ui/Dialog';
import { useModalIsolation } from './useModalIsolation';

function Overlay({ onAnswer }: { onAnswer: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useModalIsolation(ref, true);
  return createPortal(
    <div ref={ref} role="alertdialog" aria-label="Are you safe?">
      <button onClick={onAnswer}>I am safe</button>
    </div>,
    document.body,
  );
}

afterEach(cleanup);

describe('a full-screen overlay above an open sheet', () => {
  it('takes taps, and leaves the sheet open', async () => {
    const onOpenChange = vi.fn();
    const onAnswer = vi.fn();
    const sheet = (overlay: boolean) => (
      <>
        <Dialog open onOpenChange={onOpenChange} title="Settings" closeLabel="Close">
          <input aria-label="Name" />
        </Dialog>
        {overlay ? <Overlay onAnswer={onAnswer} /> : null}
      </>
    );
    const view = render(sheet(false));
    // Radix starts listening for taps outside the sheet after a moment.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(getComputedStyle(document.body).pointerEvents).toBe('none');
    view.rerender(sheet(true));
    const overlay = screen.getByRole('alertdialog');
    expect(getComputedStyle(overlay).pointerEvents).toBe('auto');
    const button = screen.getByText('I am safe');
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(onAnswer).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
    // The same tap on the page itself does close the sheet: the test sees what Radix hears.
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
