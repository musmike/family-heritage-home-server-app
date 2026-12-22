import { useId } from 'react';
import styles from './ResponsiveFilterLayout.module.css';

export interface SortChoice {
  value: string;
  label: string;
}

interface SortChoiceListProps {
  value: string;
  options: SortChoice[];
  onChange: (value: string) => void;
}

export default function SortChoiceList({ value, options, onChange }: SortChoiceListProps) {
  const groupName = useId();

  return (
    <div className={styles.sortChoices} role="radiogroup" aria-label="Opcje sortowania">
      {options.map(option => (
        <label key={option.value} className={styles.sortChoice}>
          <input
            type="radio"
            name={groupName}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
