import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Bus, Car, Footprints, Plus, Train, Trash2, Truck } from "lucide-react";
import { api } from "../lib/api";
import { decodePolyline, lengthMeters } from "../lib/polyline";
import { getTypeColor, shouldSnapToRoads } from "../lib/transportColors";
import LineEditor from "../components/LineEditor";
import { LoadingState } from "../components/StatusMessage";
import PageHeader from "../components/PageHeader";

const blankStep = {
  transport_type_id: "", board_at: "", alight_at: "",
  fare: "", minutes: "", landmark: "", instructions: "",
  line_points: null, line_polyline: null, line_snapped: null,
};

function lineSummary(step) {
  const hasLine = Boolean(step.line_polyline || (Array.isArray(step.line_points) && step.line_points.length));
  if (!hasLine) return null;

  const editablePoints = Array.isArray(step.line_points) && step.line_points.length
    ? step.line_points
    : decodePolyline(step.line_polyline);
  const geometry = step.line_polyline ? decodePolyline(step.line_polyline) : editablePoints;
  return {
    pointCount: editablePoints.length,
    length: lengthMeters(geometry),
    snapped: step.line_snapped === true,
  };
}

function VehicleIcon({ name }) {
  const normalized = name.toLowerCase();
  const Icon = normalized.includes("train") || normalized.includes("rail") || normalized.includes("mrt") || normalized.includes("lrt")
    ? Train
    : normalized.includes("walk") || normalized.includes("foot") ? Footprints
      : normalized.includes("truck") ? Truck
        : normalized.includes("car") || normalized.includes("taxi") ? Car : Bus;
  return <Icon size={18} strokeWidth={1.75} aria-hidden="true" />;
}

export default function RouteForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const fromId = params.get("from");
  const sourceId = id || fromId;
  const nav = useNavigate();
  const [types, setTypes] = useState([]);
  const [typesLoading, setTypesLoading] = useState(true);
  const [typesError, setTypesError] = useState("");
  const [form, setForm] = useState({ title: "", origin_name: "", destination_name: "", notes: "" });
  const [steps, setSteps] = useState([{ ...blankStep }]);
  const [loading, setLoading] = useState(Boolean(sourceId));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lineEditorIndex, setLineEditorIndex] = useState(null);

  useEffect(() => {
    api("/transport-types")
      .then(setTypes)
      .catch((requestError) => setTypesError(requestError.message))
      .finally(() => setTypesLoading(false));
    if (!sourceId) return;
    api(`/routes/${sourceId}`)
      .then((r) => {
        setForm({
          title: fromId ? `Correction: ${r.title}` : r.title,
          origin_name: r.origin_name,
          destination_name: r.destination_name,
          notes: fromId ? "" : r.notes || "",
        });
        setSteps(r.route_steps.map((s) => ({
          transport_type_id: s.transport_type_id ?? "",
          board_at: s.board_at,
          alight_at: s.alight_at,
          fare: s.fare ?? "",
          minutes: s.minutes ?? "",
          landmark: s.landmark ?? "",
          instructions: s.instructions ?? "",
          line_points: fromId ? null : s.line_points ?? null,
          line_polyline: fromId ? null : s.line_polyline ?? null,
          line_snapped: fromId ? null : s.line_snapped ?? null,
        })));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [sourceId, fromId]);

  const setField = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const setStep = (index, key, value) => setSteps((current) => current.map((step, stepIndex) => (stepIndex === index ? { ...step, [key]: value } : step)));
  const addStep = () => setSteps((current) => current.length < 15 ? [...current, { ...blankStep }] : current);
  const removeStep = (index) => setSteps((current) => current.length > 1 ? current.filter((_, stepIndex) => stepIndex !== index) : current);
  const changeVehicle = (index, transportTypeId) => {
    const previousStep = steps[index];
    const previousType = types.find((type) => String(type.id) === String(previousStep.transport_type_id));
    const nextType = types.find((type) => String(type.id) === String(transportTypeId));
    const hasLine = Boolean(previousStep.line_polyline || previousStep.line_points?.length);
    setSteps((current) => current.map((step, stepIndex) => (
      stepIndex === index
        ? {
          ...step,
          transport_type_id: transportTypeId,
          _snapDefaultChanged: hasLine &&
            shouldSnapToRoads(previousType) !== shouldSnapToRoads(nextType),
        }
        : step
    )));
  };
  const saveStepLine = (index, lineFields) => {
    setSteps((current) => current.map((step, stepIndex) => (
      stepIndex === index
        ? { ...step, ...lineFields, _snapDefaultChanged: false }
        : step
    )));
    setLineEditorIndex(null);
  };
  const clearStepLine = (index) => {
    saveStepLine(index, { line_points: null, line_polyline: null, line_snapped: null });
  };
  const move = (index, direction) => setSteps((current) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= current.length) return current;
    const next = [...current];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    return next;
  });

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const payloadSteps = steps.map((step) => {
        const payloadStep = { ...step };
        delete payloadStep._snapDefaultChanged;
        return payloadStep;
      });
      const body = { ...form, steps: payloadSteps, based_on_route_id: fromId || undefined };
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
  const title = id ? "Edit route" : fromId ? "Correct this route" : "Post a route";

  return (
    <div className="page route-editor-page">
      <PageHeader title={title} subtitle="Add the details commuters need to follow your route." />
      {fromId && <p className="route-correction-note">The AI steps are filled in. Fix anything that is wrong, then save it as your own route.</p>}
      <form onSubmit={submit} className="route-form route-editor-form" aria-label="Route details">
        <section className="card route-form-section" aria-labelledby="route-details-heading">
          <h2 id="route-details-heading">Route details</h2>
          <label className="field" htmlFor="route-title"><span>Route title</span><input id="route-title" placeholder="e.g. Lipa Public Market to SM Mall of Asia" value={form.title} onChange={setField("title")} required /></label>
          <div className="route-place-fields">
            <label className="field" htmlFor="route-origin"><span>Origin</span><input id="route-origin" value={form.origin_name} onChange={setField("origin_name")} required /></label>
            <label className="field" htmlFor="route-destination"><span>Destination</span><input id="route-destination" value={form.destination_name} onChange={setField("destination_name")} required /></label>
          </div>
          <label className="field" htmlFor="route-notes"><span>Notes <small>(optional)</small></span><textarea id="route-notes" placeholder="Tips, best time to travel, or warnings" rows={3} value={form.notes} onChange={setField("notes")} /></label>
        </section>
        <section className="card route-form-section" aria-labelledby="route-steps-heading">
          <div className="route-section-heading"><div><h2 id="route-steps-heading">Steps</h2><p>Add each vehicle or walking segment in order.</p></div></div>
          {typesLoading && <p className="muted" role="status">Loading vehicle types...</p>}
          {typesError && <p className="error" role="alert">Vehicle types could not be loaded: {typesError}</p>}
          <div className="route-step-list">
            {steps.map((step, index) => {
              const selectedType = types.find((type) => String(type.id) === String(step.transport_type_id));
              const line = lineSummary(step);
              return (
                <article className="step-edit" key={index}>
                  <header className="step-edit-header">
                    <span className="step-number">{index + 1}</span>
                    <label className="field step-vehicle-field" htmlFor={`step-${index}-vehicle`}>
                      <span>Vehicle</span>
                      <span className="vehicle-select-wrap">
                        <VehicleIcon name={selectedType?.name || "Bus"} />
                        <select id={`step-${index}-vehicle`} value={step.transport_type_id} onChange={(event) => changeVehicle(index, event.target.value)}><option value="">Choose vehicle</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
                        <span className="vehicle-color-swatch" style={{ "--vehicle-line-color": getTypeColor(selectedType) }} aria-hidden="true" />
                      </span>
                    </label>
                    <div className="step-toolbar">
                      <button type="button" className="step-icon-button" aria-label={`Move step ${index + 1} up`} title="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={18} strokeWidth={1.75} aria-hidden="true" /></button>
                      <button type="button" className="step-icon-button" aria-label={`Move step ${index + 1} down`} title="Move down" disabled={index === steps.length - 1} onClick={() => move(index, 1)}><ArrowDown size={18} strokeWidth={1.75} aria-hidden="true" /></button>
                      <button type="button" className="step-icon-button step-remove" aria-label={`Remove step ${index + 1}`} title="Remove step" disabled={steps.length === 1} onClick={() => removeStep(index)}><Trash2 size={18} strokeWidth={1.75} aria-hidden="true" /></button>
                    </div>
                  </header>
                  <div className="step-line-controls">
                    <button
                      type="button"
                      className="btn-secondary step-line-edit"
                      disabled={!selectedType}
                      onClick={() => setLineEditorIndex(index)}
                    >
                      {line ? "Edit line" : "Draw line"}
                    </button>
                    {line && (
                      <div className="step-line-summary">
                        <span className="step-line-status">
                          Line: {line.pointCount} points, {(line.length / 1000).toFixed(1)} km{line.snapped ? ", snapped" : ", straight"}
                        </span>
                        <button type="button" className="btn-ghost step-line-remove" onClick={() => clearStepLine(index)}>
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                  {step._snapDefaultChanged && (
                    <p className="step-line-note">
                      This vehicle has a different snap-to-roads default; the saved line setting is unchanged.
                    </p>
                  )}
                  <div className="route-place-fields">
                    <label className="field" htmlFor={`step-${index}-board`}><span>Board at</span><input id={`step-${index}-board`} value={step.board_at} onChange={(event) => setStep(index, "board_at", event.target.value)} required /></label>
                    <label className="field" htmlFor={`step-${index}-alight`}><span>Get off at</span><input id={`step-${index}-alight`} value={step.alight_at} onChange={(event) => setStep(index, "alight_at", event.target.value)} required /></label>
                  </div>
                  <div className="route-place-fields">
                    <label className="field" htmlFor={`step-${index}-fare`}><span>Fare <small>(optional)</small></span><input id={`step-${index}-fare`} type="number" min="0" step="0.01" placeholder="₱" value={step.fare} onChange={(event) => setStep(index, "fare", event.target.value)} /></label>
                    <label className="field" htmlFor={`step-${index}-minutes`}><span>Minutes <small>(optional)</small></span><input id={`step-${index}-minutes`} type="number" min="0" placeholder="Duration" value={step.minutes} onChange={(event) => setStep(index, "minutes", event.target.value)} /></label>
                  </div>
                  <label className="field" htmlFor={`step-${index}-landmark`}><span>Landmark <small>(optional)</small></span><input id={`step-${index}-landmark`} placeholder="Near the boarding point" value={step.landmark} onChange={(event) => setStep(index, "landmark", event.target.value)} /></label>
                  <label className="field" htmlFor={`step-${index}-instructions`}><span>Instructions <small>(optional)</small></span><textarea id={`step-${index}-instructions`} placeholder="What to tell the driver or look for" rows={2} value={step.instructions} onChange={(event) => setStep(index, "instructions", event.target.value)} /></label>
                </article>
              );
            })}
          </div>
          <button type="button" className="add-route-step" disabled={steps.length >= 15} onClick={addStep}><Plus size={18} strokeWidth={1.75} aria-hidden="true" /> Add step</button>
        </section>
        {error && <p className="error route-form-error" role="alert">{error}</p>}
        <div className="route-form-action-bar">
          <button type="button" className="btn-secondary" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn" disabled={busy} aria-busy={busy}>{busy ? "Saving..." : "Save route"}</button>
        </div>
      </form>
      {lineEditorIndex !== null && steps[lineEditorIndex] && (
        <LineEditor
          key={lineEditorIndex}
          step={steps[lineEditorIndex]}
          stepIndex={lineEditorIndex}
          allSteps={steps}
          transportType={types.find((type) => String(type.id) === String(steps[lineEditorIndex].transport_type_id))}
          transportTypes={types}
          onSave={(lineFields) => saveStepLine(lineEditorIndex, lineFields)}
          onClose={() => setLineEditorIndex(null)}
        />
      )}
    </div>
  );
}
