import { useEffect, useState } from 'react';
import fractalsImg from '@/assets/fractals.png';
import { useAuth } from '@/auth/AuthContext';
import { FRACTAL_NAMES } from '@/data/fractals';
import { LiveEvent, LiveNotifier } from '@/services/liveNotifier';
import { addSkip, getSkips, upvoteSkip } from '@/services/skipService';

function feedTextForEvent(event) {
  if (event.type === LiveEvent.System) {
    return `WebSocket ${event.value.msg}`;
  }
  if (event.type === LiveEvent.Skip) {
    const title = event.value.title ? ` (“${event.value.title}”)` : '';
    return `submitted a skip for ${event.value.fractal}${title}`;
  }
  if (event.type === LiveEvent.Vote) {
    return `upvoted a tip on ${event.value.fractal}`;
  }
  return 'sent an update';
}

export function Fractals() {
  const { user } = useAuth();
  const [skips, setSkips] = useState([]);
  const [liveFeed, setLiveFeed] = useState([]);
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [fractal, setFractal] = useState(FRACTAL_NAMES[0]);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [voteMessage, setVoteMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSkips()
      .then((rows) => {
        if (!cancelled) setSkips(rows);
      })
      .catch(() => {
        if (!cancelled) setVoteMessage('Could not load skips from the service.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleLiveEvent(event) {
      if (event.type === LiveEvent.System) {
        setSocketStatus(event.value.msg);
      }

      const entry = {
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: event.type,
        from: event.from,
        text: feedTextForEvent(event),
        at: new Date().toLocaleTimeString(),
      };
      setLiveFeed((prev) => [entry, ...prev].slice(0, 8));

      // Apply skip/vote deltas from the payload instead of refetching the list.
      if (event.type === LiveEvent.Skip && event.value.skip) {
        const skip = event.value.skip;
        setSkips((prev) => {
          if (prev.some((row) => row.id === skip.id)) {
            return prev.map((row) => (row.id === skip.id ? skip : row));
          }
          return [skip, ...prev];
        });
      } else if (event.type === LiveEvent.Vote && event.value.skipId) {
        const { skipId, votes } = event.value;
        setSkips((prev) =>
          prev.map((row) =>
            row.id === skipId
              ? { ...row, votes: typeof votes === 'number' ? votes : row.votes + 1 }
              : row
          )
        );
      }
    }

    LiveNotifier.addHandler(handleLiveEvent);
    return () => {
      LiveNotifier.removeHandler(handleLiveEvent);
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setFormMessage('');

    if (!user) {
      setFormError('Sign in to submit a skip.');
      return;
    }
    if (!title.trim() || !notes.trim()) {
      setFormError('Title and notes are required.');
      return;
    }
    if (notes.trim().length > 500) {
      setFormError('Notes must be 500 characters or fewer.');
      return;
    }

    const trimmedTitle = title.trim();
    const result = await addSkip({ fractal, title: trimmedTitle, notes });
    if (!result.ok) {
      setFormError(result.error);
      if (result.skips.length) setSkips(result.skips);
      return;
    }
    setSkips(result.skips);
    const created = [...result.skips]
      .reverse()
      .find(
        (row) =>
          row.fractal === fractal &&
          row.title === trimmedTitle &&
          row.submittedBy === user.username
      );
    LiveNotifier.broadcastEvent(user.username, LiveEvent.Skip, {
      fractal,
      title: trimmedTitle,
      skip: created,
    });
    setTitle('');
    setNotes('');
    setFormMessage('Skip submitted.');
  }

  async function handleUpvote(skipId) {
    setVoteMessage('');
    if (!user) {
      setVoteMessage('Sign in to upvote skips.');
      return;
    }
    const skip = skips.find((row) => row.id === skipId);
    const result = await upvoteSkip(skipId);
    if (result.skips.length) setSkips(result.skips);
    if (result.ok) {
      const updated = result.skips.find((row) => row.id === skipId);
      LiveNotifier.broadcastEvent(user.username, LiveEvent.Vote, {
        fractal: skip?.fractal || 'a fractal',
        skipId,
        votes: updated?.votes,
      });
    }
    setVoteMessage(result.ok ? 'Vote recorded.' : result.error);
  }

  return (
    <main className="container py-4">
      <section className="page-intro">
        <h1>Fractal Skips</h1>
        <p className="intro">
          Browse and contribute crowd-sourced skip routes for Mistlock Sanctuary
          fractals. Tips are loaded from the service and update live as activity
          appears in the feed below.
        </p>
        <figure className="hero-frame">
          <img src={fractalsImg} alt="Crystalline fractal platforms over mist" />
        </figure>
      </section>

      <section className="mt-5">
        <h2>Live updates</h2>
        <p>
          Sign in to join the authenticated WebSocket feed. Peer skip submissions
          and votes appear here instantly. Connection status:{' '}
          <span className={`live-status live-status-${socketStatus}`}>
            {socketStatus}
          </span>
        </p>
        <ul className="notification list-group">
          {liveFeed.length === 0 && (
            <li className="list-group-item">
              <em>Waiting for live activity…</em>
            </li>
          )}
          {liveFeed.map((entry) => (
            <li className={`list-group-item live-entry live-entry-${entry.kind}`} key={entry.id}>
              <span className="live-time">{entry.at}</span>
              {entry.kind !== LiveEvent.System && (
                <span className="live-from">{entry.from}</span>
              )}{' '}
              <span className="live-message">{entry.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5">
        <h2>Submit a skip</h2>
        {!user && (
          <p>
            <em>Sign in to enable the submission form.</em>
          </p>
        )}
        {formError && <p className="form-feedback form-feedback-error">{formError}</p>}
        {formMessage && <p className="form-feedback form-feedback-ok">{formMessage}</p>}
        <form className="lookup-form panel" onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="form-label" htmlFor="fractal">
              Fractal
            </label>
            <select
              className="form-select"
              id="fractal"
              value={fractal}
              onChange={(e) => setFractal(e.target.value)}
              disabled={!user}
            >
              {FRACTAL_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="skip-title">
              Title
            </label>
            <input
              className="form-control"
              type="text"
              id="skip-title"
              placeholder="Short name for the skip"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!user}
            />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="skip-notes">
              Notes
            </label>
            <textarea
              className="form-control"
              id="skip-notes"
              rows={4}
              maxLength={500}
              placeholder="Describe the route, timing, and any gear swaps"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={!user}
            ></textarea>
            <div className="form-text">{notes.length}/500</div>
          </div>
          <button className="btn btn-mist" type="submit" disabled={!user}>
            Submit skip
          </button>
        </form>
      </section>

      <section className="mt-5">
        <h2>Skips from the database</h2>
        <p>
          Seed tips and community submissions live in MongoDB. The table refreshes
          when WebSocket peers submit or upvote.
        </p>
        {voteMessage && <p className="form-feedback">{voteMessage}</p>}
        <div className="table-responsive">
          <table className="table table-hover mist-table">
            <thead>
              <tr>
                <th>Fractal</th>
                <th>Skip</th>
                <th>Submitted by</th>
                <th>Votes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {skips.map((skip) => (
                <tr key={skip.id}>
                  <td>{skip.fractal}</td>
                  <td>
                    <strong>{skip.title}</strong>
                    <div className="skip-notes">{skip.notes}</div>
                  </td>
                  <td>{skip.submittedBy}</td>
                  <td>{skip.votes}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-mist-ghost"
                      onClick={() => handleUpvote(skip.id)}
                      disabled={!user}
                    >
                      Upvote
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
