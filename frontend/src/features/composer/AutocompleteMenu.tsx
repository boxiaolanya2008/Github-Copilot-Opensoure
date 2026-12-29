import { cx } from '@/lib/utils';

export interface AutocompleteEntry {
  id: string;
  label: string;
  hint?: string;
  description?: string;
}

interface AutocompleteMenuProps {
  menuId: string;
  label: string;
  entries: AutocompleteEntry[];
  activeIndex: number;
  onSelect: (entry: AutocompleteEntry) => void;
  onHover: (index: number) => void;
}

export function AutocompleteMenu({ menuId, label, entries, activeIndex, onSelect, onHover }: AutocompleteMenuProps) {
  if (entries.length === 0) return null;

  return (
    <div className="composer-popup">
      <div className="composer-popup-label" id={`${menuId}-label`}>
        {label}
      </div>
      <ul className="composer-popup-list" id={menuId} role="listbox" aria-labelledby={`${menuId}-label`}>
        {entries.map((entry, index) => (
          <li key={entry.id} role="presentation">
            <button
              id={`${menuId}-option-${index}`}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={cx('composer-popup-item', index === activeIndex && 'is-active')}
              onMouseEnter={() => onHover(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(entry)}
            >
              <span className="composer-popup-item-main">
                <span className="composer-popup-item-label">{entry.label}</span>
                {entry.hint && <span className="composer-popup-item-hint">{entry.hint}</span>}
              </span>
              {entry.description && <span className="composer-popup-item-desc">{entry.description}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
