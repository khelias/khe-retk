import type { ReactNode } from 'react';

interface MoneyRowProps {
  /** The first cell: the day a sum is paid or due by. A stay's own rows have
   *  none, since the stay says when. */
  date?: string;
  /** What the sum is for, as text or as a link to the page that sells it. */
  label: ReactNode;
  /** A quiet second line under the label: whose, how, by what rule. */
  context?: string;
  amount: string;
  /** Where the sum stands, in a cell of its own after the amount: paid, due. */
  state?: string;
}

/**
 * One sum as a row a column can be read down: what it is, the amount, and
 * where it stands. The practical hub's money register and a stay's own sums
 * are both lists of this row, so the two read alike (the stay's without the
 * date cell).
 */
export function MoneyRow({ date, label, context, amount, state }: MoneyRowProps) {
  return (
    <li className={`money__row ${date === undefined ? 'money__row--undated' : ''}`}>
      {date === undefined ? null : <span className="money__date">{date}</span>}
      <span className="money__what">
        {label}
        {context ? <small>{context}</small> : null}
      </span>
      <span className="money__amount">{amount}</span>
      {state ? <span className="money__state">{state}</span> : null}
    </li>
  );
}
