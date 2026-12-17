export default function Loading() {
  return (
    <div className="stack-lg" aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 90, maxWidth: 520 }} />
      <div className="dash2">
        <div className="col"><div className="skel" style={{ height: 260 }} /><div className="skel" style={{ height: 420 }} /></div>
        <div className="col"><div className="skel" style={{ height: 300 }} /><div className="skel" style={{ height: 200 }} /></div>
      </div>
    </div>
  );
}
