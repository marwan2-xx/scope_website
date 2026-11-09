import { Link } from 'react-router-dom';
import { Empty } from '../components/States.jsx';

export default function NotFound() {
  return (
    <Empty title="Page not found">
      <p className="muted">That link does not lead anywhere.</p>
      <Link to="/" className="btn btn-primary">Back to the feed</Link>
    </Empty>
  );
}