'use client';

import { EngineSchema, type Engine } from '@/lib/schema/project';

export function EnginePicker({ value, onChange }: { value: Engine; onChange: (engine: Engine) => void }) {
  return (
    <fieldset>
      <legend className='mb-2 font-bold'>מנוע רינדור</legend>
      <div className='flex gap-6'>
        {EngineSchema.options.map((option) => (
          <label key={option} className='flex cursor-pointer items-center gap-2'>
            <input type='radio' name='engine' checked={value === option} onChange={() => onChange(option)} />
            <bdi>{option === 'remotion' ? 'Remotion' : 'Hyperframes'}</bdi>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
