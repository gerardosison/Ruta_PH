import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { LoadingState } from "../components/StatusMessage";

const blankStep = {
  transport_type_id: "", board_at: "", alight_at: "",
  fare: "", minutes: "", landmark: "", instructions: "",
};

export default function RouteForm() {
  const { id } = useParams();                 // set when editing
  const [params] = useSearchParams();
  const fromId = params.get("from");          // set when correcting an AI route
  const sourceId = id || fromId;
  const nav = useNavigate();

  const [types, setTypes] = useState([]);
  const [form, setForm] = useState({ title: "", origin_name: "", destination_name: "", notes: "" });
  const [steps, setSteps] = useState([{ ...blankStep }]);
  const [loading, setLoading] = useState(Boolean(sourceId));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/transport-types").then(setTypes).catch(() => {});
    if (!sourceId) return;
    api(`/routes/${sourceId}`)
      .then((r) => {
        setForm({
          title: fromId ? `Correction: ${r.title}` : r.title,
          origin_name: r.origin_name,
          destination_name: r.destination_name,
          notes: fromId ? "" : r.notes || "",
        });
        setSteps(
          r.route_steps.map((s) => ({
            transport_type_id: s.transport_type_id ?? "",
            board_at: s.board_at,
            alight_at: s.alight_at,
            fare: s.fare ?? "",
            minutes: s.minutes ?? "",
            landmark: s.landmark ?? "",
            instructions: s.instructions ?? "",
          }))
        );
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [sourceId, fromId]);

  const setField = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setStep = (i, k, v) =>
    setSteps(steps.map((s, idx) => (idx === i ? { ...s, [k]: v } : s)));
  const addStep = () => steps.length < 15 && setSteps([...steps, { ...blankStep }]);
  const removeStep = (i) => steps.length > 1 && setSteps(steps.filter((_, idx) => idx !== i));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    const copy = [...steps];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setSteps(copy);
  };

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = { ...form, steps, based_on_route_id: fromId || undefined };
      const saved = id
        ? await api(`/routes/${id}`, { method: "PUT", body })
        : await api("/routes", { method: "POST", body });
      nav(`/routes/${saved.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (loading) return <div className="page"><LoadingState>Loading route form...</LoadingState></div>;

  return (
    <div className="page">
      <h2>{id ? "Edit route" : fromId ? "Correct this route" : "Post a route"}</h2>
      {fromId && <p><small>The AI steps are filled in. Fix anything that is wrong, then save it as your own route.</small></p>}

      <form onSubmit={submit} className="route-form" aria-label="Route details">
        <input aria-label="Route title" placeholder="Title (e.g. Lipa Public Market to SM Mall of Asia)" value={form.title} onChange={setField("title")} required />
        <input aria-label="Origin" placeholder="Origin" value={form.origin_name} onChange={setField("origin_name")} required />
        <input aria-label="Destination" placeholder="Destination" value={form.destination_name} onChange={setField("destination_name")} required />
        <textarea aria-label="Route notes" placeholder="Notes (tips, best time to travel, warnings)" rows={3} value={form.notes} onChange={setField("notes")} />

        <h3>Steps</h3>
        {steps.map((s, i) => (
          <div className="step-edit" key={i}>
            <strong>Step {i + 1}</strong>
            <select aria-label={`Step ${i + 1} vehicle`} value={s.transport_type_id} onChange={(e) => setStep(i, "transport_type_id", e.target.value)}>
              <option value="">Choose vehicle</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <input aria-label={`Step ${i + 1} board at`} placeholder="Board at" value={s.board_at} onChange={(e) => setStep(i, "board_at", e.target.value)} required />
            <input aria-label={`Step ${i + 1} alight at`} placeholder="Alight at (or transfer point)" value={s.alight_at} onChange={(e) => setStep(i, "alight_at", e.target.value)} required />
            <div className="row">
              <input aria-label={`Step ${i + 1} fare`} type="number" min="0" step="0.01" placeholder="Fare (₱)" value={s.fare} onChange={(e) => setStep(i, "fare", e.target.value)} />
              <input aria-label={`Step ${i + 1} minutes`} type="number" min="0" placeholder="Minutes" value={s.minutes} onChange={(e) => setStep(i, "minutes", e.target.value)} />
            </div>
            <input aria-label={`Step ${i + 1} landmark`} placeholder="Landmark near the boarding point" value={s.landmark} onChange={(e) => setStep(i, "landmark", e.target.value)} />
            <textarea aria-label={`Step ${i + 1} instructions`} placeholder="Instructions (what to tell the driver, what signboard to look for)" rows={2} value={s.instructions} onChange={(e) => setStep(i, "instructions", e.target.value)} />
            <div className="row">
              <button type="button" aria-label={`Move step ${i + 1} up`} onClick={() => move(i, -1)}>↑</button>
              <button type="button" aria-label={`Move step ${i + 1} down`} onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="danger" onClick={() => removeStep(i)}>Remove step</button>
            </div>
          </div>
        ))}
        <button type="button" onClick={addStep}>+ Add step</button>

        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Saving..." : "Save route"}</button>
      </form>
    </div>
  );
}