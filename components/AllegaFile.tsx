'use client';

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { allegaFile } from '@/lib/actions/conti';

function Etichetta({ testo }: { testo: string }) {
  const { pending } = useFormStatus();
  return <span>{pending ? 'Carico…' : testo}</span>;
}

// Allega la fattura (PDF o foto) a una spesa già registrata: si sceglie il file e parte da solo.
export default function AllegaFile({ id, anno, testo = '+ Allega' }: { id: string; anno: number; testo?: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={allegaFile} className="allega">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="anno" value={anno} />
      <label className="btn sm ghost">
        <Etichetta testo={testo} />
        <input type="file" name="allegato" accept="application/pdf,image/*" hidden
          onChange={(e) => { if (e.currentTarget.files?.length) form.current?.requestSubmit(); }} />
      </label>
    </form>
  );
}
