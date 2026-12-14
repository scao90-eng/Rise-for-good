'use client';

import { useFormStatus } from 'react-dom';

export default function SubmitButton({ children, pendingText = 'Attendi…', className = 'btn pri' }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" disabled={pending}>{pending ? pendingText : children}</button>;
}
