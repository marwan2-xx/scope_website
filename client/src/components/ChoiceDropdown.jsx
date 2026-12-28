import { useEffect, useId, useRef, useState } from 'react';

export default function ChoiceDropdown({
  label, options, value, onChange, editable = false, placeholder, disabled, onEnter,
}) {
  const id = useId();
  const input = useRef(null);
  const popup = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = options.findIndex((option) => option.value === value);
  const choices = editable
    ? options.filter((option) => option.label.toLowerCase().includes(value.trim().toLowerCase()))
    : options;
  const expanded = open && !disabled;

  useEffect(() => {
    if (expanded && active >= 0) popup.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, expanded]);

  function choose(choice) {
    onChange(choice.value);
    setOpen(false);
    setActive(-1);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === 'Escape' && expanded) {
      event.preventDefault();
      setOpen(false);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const start = expanded ? active : editable ? -1 : selected;
      const next = start < 0 && key === 'ArrowUp' ? choices.length - 1
        : start + (key === 'ArrowDown' ? 1 : -1);
      setActive(Math.min(choices.length - 1, Math.max(0, next)));
    } else if (!editable && expanded && (key === 'Home' || key === 'End')) {
      event.preventDefault();
      setActive(key === 'Home' ? 0 : choices.length - 1);
    } else if (key === 'Enter' || (!editable && key === ' ')) {
      event.preventDefault();
      if (expanded && choices[active]) choose(choices[active]);
      else if (editable) {
        setOpen(false);
        onEnter?.();
      } else {
        setOpen(true);
        setActive(selected);
      }
    }
  }

  return (
    <div className="choice-field">
      <label htmlFor={id}>{label}</label>
      <div className="choice-dropdown" onBlur={() => setOpen(false)}>
        <input id={id} ref={input} role="combobox" autoComplete="off"
          aria-expanded={expanded} aria-controls={expanded ? id + '-list' : undefined}
          aria-activedescendant={expanded && choices[active] ? id + '-' + active : undefined}
          aria-autocomplete={editable ? 'list' : 'none'}
          value={editable ? value : options[selected]?.label ?? ''}
          placeholder={placeholder} readOnly={!editable} maxLength={editable ? 100 : undefined}
          disabled={disabled} onKeyDown={handleKey}
          onClick={() => { setOpen(true); setActive(editable ? -1 : selected); }}
          onChange={(event) => {
            onChange(event.target.value);
            setActive(-1);
            setOpen(true);
          }} />
        <button type="button" className="choice-toggle" tabIndex={-1} aria-label="Toggle options"
          disabled={disabled} onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            input.current.focus();
            setOpen(!expanded);
            setActive(editable ? -1 : selected);
          }}>⌄</button>
        {expanded && (
          <div className="choice-popup">
            <div id={id + '-list'} className="choice-options" role="listbox" aria-label={label} ref={popup}>
              {choices.map((choice, index) => (
                <div id={id + '-' + index} role="option" key={choice.value}
                  aria-selected={choice.value === value} data-active={index === active}
                  onMouseDown={(event) => event.preventDefault()} onClick={() => choose(choice)}>
                  {choice.label}
                </div>
              ))}
            </div>
            {choices.length === 0 && <p className="small muted choice-empty">No matching suggestions. You can add your own title.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
