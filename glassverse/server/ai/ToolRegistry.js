import { z } from 'zod';
import {
  REGIONS,
  LANDMARKS,
  DISCOVERIES,
  MODES,
  PRESETS,
  regionAt,
  regionById,
  landmarkById,
  bearing,
} from '../../shared/world.js';

const tools = new Map();
function register(name, description, argument, values, run) {
  const fields = argument ? { [argument]: z.enum(values) } : {};
  const parameters = {
    type: 'object',
    properties: argument ? { [argument]: { type: 'string', enum: values } } : {},
    required: argument ? [argument] : [],
    additionalProperties: false,
  };
  tools.set(name, {
    schema: z.object(fields).strict(),
    definition: { type: 'function', function: { name, description, parameters } },
    run,
  });
}
const current = (c) => regionById(regionAt(c.x, c.z));
register(
  'get_player_location',
  'Read the visitor’s present world coordinates in metres.',
  null,
  null,
  (c) => ({ x: c.x, y: c.y, z: c.z }),
);
register(
  'get_current_region',
  'Identify the geographical region containing the visitor.',
  null,
  null,
  current,
);
register(
  'get_nearby_landmarks',
  'List landmarks in order of walking distance, with compass directions.',
  null,
  null,
  (c) =>
    LANDMARKS.map((l) => ({
      id: l.id,
      name: l.name,
      metres: Math.round(Math.hypot(l.x - c.x, l.z - c.z)),
      direction: bearing(c, l),
    })).sort((a, b) => a.metres - b.metres),
);
register(
  'get_available_discoveries',
  'List specimens in the current region and which ones the visitor has recorded.',
  null,
  null,
  (c) =>
    DISCOVERIES.filter((d) => d.region === current(c).id).map((d) => ({
      id: d.id,
      name: d.name,
      found: c.discoveries.includes(d.id),
      metres: Math.round(Math.hypot(c.x - d.x, c.z - d.z)),
    })),
);
register(
  'get_world_information',
  'Read field notes for a region.',
  'region_id',
  REGIONS.map((r) => r.id),
  (c, a) => regionById(a.region_id),
);
register(
  'navigate_to_landmark',
  'Place a walking waypoint. This never moves the visitor.',
  'landmark_id',
  LANDMARKS.map((l) => l.id),
  (c, a, act) => {
    const l = landmarkById(a.landmark_id);
    act();
    return {
      destination: l.name,
      direction: bearing(c, l),
      metres: Math.round(Math.hypot(c.x - l.x, c.z - l.z)),
    };
  },
);
register(
  'set_camera_mode',
  'Switch camera when requested by the visitor.',
  'mode',
  MODES,
  (c, a, act) => {
    act();
    return { mode: a.mode };
  },
);
register(
  'set_environment_preset',
  'Change the sky and illumination on request.',
  'preset',
  PRESETS,
  (c, a, act) => {
    act();
    return { preset: a.preset };
  },
);
register(
  'show_discovery',
  'Open a previously collected field note.',
  'discovery_id',
  DISCOVERIES.map((d) => d.id),
  (c, a, act) => {
    if (!c.discoveries.includes(a.discovery_id))
      return { error: 'This specimen must first be examined in the world.' };
    act();
    return DISCOVERIES.find((d) => d.id === a.discovery_id);
  },
);
export const definitions = Array.from(tools.values(), (t) => t.definition);
export function runTool(name, args, context, actions) {
  const entry = tools.get(name);
  if (!entry) return { error: 'Unknown tool.' };
  const parsed = entry.schema.safeParse(args);
  if (!parsed.success) return { error: 'Invalid tool arguments.' };
  return entry.run(context, parsed.data, () => {
    if (actions.length < 8) actions.push({ name, arguments: parsed.data });
  });
}
