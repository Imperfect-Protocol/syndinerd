/** The balloon's text with its numerals in gold — the same emphasis the
 *  chat console gives a key figure in <strong>. */
export function BalloonNumbers({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\d+)/g).map((part, n) =>
        /^\d/.test(part) ? (
          <span key={n} className="balloon-number">{part}</span>
        ) : (
          part
        )
      )}
    </>
  );
}
