import { curve, type Coord } from './geo';
import {
  nearestNode,
  pathFromSearch,
  searchFrom,
  type FlowGraph,
  type GraphSearch,
} from './gridGraph';
import { isoForPoint, type Scenario, type StoryHour } from './sandbox';
import { daylightFactor } from './terminator';
import { buildPlantIndex, nearbyPlants, type Fuel, type PowerPlant } from './plants';
import type { UtilityDemand } from './demand';
import {
  applyScenarioWeather,
  interpolateWeather,
  solarCloudFactor,
  windPowerFactor,
  type WeatherForecast,
} from './weather';

export type PlantDispatch = PowerPlant & {
  outputMw: number;
  pullMw: number;
  servedUtilityIds: string[];
};

export type FlowJourney = {
  plantId: string;
  utilityId: string;
  path: Coord[];
  mw: number;
  edgeIds: string[];
};

export type DispatchState = {
  plants: PlantDispatch[];
  journeys: FlowJourney[];
  plantToUtilities: Map<string, string[]>;
  utilityToPlants: Map<string, string[]>;
  corridorMw: Map<string, number>;
  corridorCongestion: Map<string, number>;
  utilityCorridors: Map<string, string[]>;
  plantCorridors: Map<string, string[]>;
};

export function emptyDispatch(plants: PowerPlant[] = []): DispatchState {
  return {
    plants: plants.map((plant) => ({
      ...plant,
      outputMw: Math.round(plant.mw * 0.45),
      pullMw: 0,
      servedUtilityIds: [],
    })),
    journeys: [],
    plantToUtilities: new Map(),
    utilityToPlants: new Map(),
    corridorMw: new Map(),
    corridorCongestion: new Map(),
    utilityCorridors: new Map(),
    plantCorridors: new Map(),
  };
}

function hash01(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function voltageCapacity(voltage: number) {
  if (voltage >= 765) return 2400;
  if (voltage >= 500) return 1500;
  if (voltage >= 345) return 900;
  return 420;
}

function regionOfUtility(utility: UtilityDemand) {
  return isoForPoint(utility.lon, utility.lat);
}

function hydroFactor(plant: PowerPlant, storyHour: StoryHour) {
  return 0.74 + 0.05 * Math.sin(storyHour * 0.11 + hash01(plant.id) * 3);
}

function nuclearFactor(plant: PowerPlant, storyHour: StoryHour) {
  return 0.93 + 0.02 * Math.sin(storyHour * 0.07 + hash01(plant.id) * 2);
}

function plantWeather(
  plant: PowerPlant,
  forecast: WeatherForecast | null,
  scenario: Scenario,
  storyHour: StoryHour,
  weatherMs: number,
) {
  const raw = interpolateWeather(forecast, plant.lon, plant.lat, weatherMs);
  return applyScenarioWeather(raw, plant.lon, plant.lat, scenario, storyHour);
}

function resourceOutput(
  plant: PowerPlant,
  scenario: Scenario,
  storyHour: StoryHour,
  utcMs: number,
  forecast: WeatherForecast | null,
  weatherMs: number,
) {
  const date = new Date(utcMs);
  const weather = plantWeather(plant, forecast, scenario, storyHour, weatherMs);
  if (plant.fuel === 'nuclear') return plant.mw * nuclearFactor(plant, storyHour);
  if (plant.fuel === 'coal') return plant.mw * 0.62;
  if (plant.fuel === 'other') return plant.mw * 0.48;
  if (plant.fuel === 'hydro') return plant.mw * hydroFactor(plant, storyHour);
  if (plant.fuel === 'solar') {
    const winterSoft = date.getUTCMonth() === 11 || date.getUTCMonth() <= 1 ? 0.78 : 1;
    return plant.mw * Math.max(0.01, daylightFactor(plant.lat, plant.lon, date) * solarCloudFactor(weather.cloud) * winterSoft);
  }
  if (plant.fuel === 'wind') return plant.mw * windPowerFactor(weather.windMph);
  return plant.mw * 0.28;
}

function geoDist(a: Coord, b: Coord) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function plantScore(
  plant: PowerPlant,
  utility: UtilityDemand,
  graph: FlowGraph | null,
  searches: Map<string, GraphSearch>,
  utilityNodes: Map<string, number>,
) {
  const search = searches.get(plant.id);
  if (graph && search && graph.nodes.length) {
    const node = utilityNodes.get(utility.id) ?? nearestNode(graph.nodes, [utility.lon, utility.lat], graph.index);
    const dist = search.dist[node];
    if (Number.isFinite(dist)) return dist + 0.04;
  }
  return (geoDist([plant.lon, plant.lat], [utility.lon, utility.lat]) * 1.35) / Math.sqrt(Math.max(plant.mw, 80) / 180);
}

export function buildPlantSearches(graph: FlowGraph | null, plants: PowerPlant[], plantIds?: Iterable<string>) {
  const searches = new Map<string, GraphSearch>();
  if (!graph?.nodes.length) return searches;
  const wanted = plantIds ? new Set(plantIds) : null;
  plants.forEach((plant, index) => {
    if (wanted && !wanted.has(plant.id)) return;
    const entry = graph.routes[index]?.entry ?? nearestNode(graph.nodes, [plant.lon, plant.lat], graph.index);
    searches.set(plant.id, searchFrom(graph, entry));
  });
  return searches;
}

function ensureSearch(
  searches: Map<string, GraphSearch>,
  graph: FlowGraph,
  plant: PowerPlant,
  plantIndex: number,
) {
  const existing = searches.get(plant.id);
  if (existing) return existing;
  const entry = graph.routes[plantIndex]?.entry ?? nearestNode(graph.nodes, [plant.lon, plant.lat], graph.index);
  const search = searchFrom(graph, entry);
  searches.set(plant.id, search);
  return search;
}

export function buildUtilityNodes(graph: FlowGraph | null, utilities: { id: string; lon: number; lat: number }[]) {
  const nodes = new Map<string, number>();
  if (!graph?.nodes.length) return nodes;
  for (const utility of utilities) {
    nodes.set(utility.id, nearestNode(graph.nodes, [utility.lon, utility.lat], graph.index));
  }
  return nodes;
}

export function corridorsForUtility(
  utility: { id: string; lon: number; lat: number },
  plantIds: string[],
  plants: PowerPlant[],
  graph: FlowGraph | null,
  searches: Map<string, GraphSearch>,
  utilityNodes: Map<string, number>,
) {
  const edgeIds: string[] = [];
  if (!graph?.nodes.length) return edgeIds;
  const target = utilityNodes.get(utility.id) ?? nearestNode(graph.nodes, [utility.lon, utility.lat], graph.index);
  for (const plantId of plantIds) {
    const plantIndex = plants.findIndex((plant) => plant.id === plantId);
    const route = graph.routes[plantIndex];
    const plant = plants[plantIndex];
    if (!route || !plant) continue;
    const search = ensureSearch(searches, graph, plant, plantIndex);
    const walked = pathFromSearch(graph, search, route.entry, target);
    for (const edgeId of walked.edgeIds) {
      if (!edgeIds.includes(edgeId)) edgeIds.push(edgeId);
    }
  }
  return edgeIds;
}

export function runDispatch(
  plants: PowerPlant[],
  utilities: UtilityDemand[],
  graph: FlowGraph | null,
  scenario: Scenario,
  storyHour: StoryHour,
  utcMs: number,
  forecast: WeatherForecast | null,
  weatherMs: number,
  cachedSearches?: Map<string, GraphSearch>,
  cachedUtilityNodes?: Map<string, number>,
): DispatchState {
  const searches = cachedSearches ?? new Map<string, GraphSearch>();
  const utilityNodes = cachedUtilityNodes ?? buildUtilityNodes(graph, utilities);
  const plantIndex = buildPlantIndex(plants);

  const regionalDemand = new Map<string, number>();
  for (const utility of utilities) {
    const region = regionOfUtility(utility);
    regionalDemand.set(region, (regionalDemand.get(region) ?? 0) + utility.demandMw);
  }

  const resource = new Map<string, number>();
  const regionalSupply = new Map<string, number>();
  for (const plant of plants) {
    const output = resourceOutput(plant, scenario, storyHour, utcMs, forecast, weatherMs);
    resource.set(plant.id, output);
    if (plant.fuel !== 'gas') {
      regionalSupply.set(plant.isoId, (regionalSupply.get(plant.isoId) ?? 0) + output);
    }
  }

  const gasPlants = plants.filter((plant) => plant.fuel === 'gas');
  const gasNameplate = new Map<string, number>();
  for (const plant of gasPlants) {
    gasNameplate.set(plant.isoId, (gasNameplate.get(plant.isoId) ?? 0) + plant.mw);
  }

  const gasTarget = new Map<string, number>();
  for (const plant of gasPlants) {
    const demand = regionalDemand.get(plant.isoId) ?? 0;
    const mustRun = regionalSupply.get(plant.isoId) ?? 0;
    const residual = Math.max(0, demand - mustRun);
    const fleet = Math.max(1, gasNameplate.get(plant.isoId) ?? plant.mw);
    const share = residual * (plant.mw / fleet);
    const floor = plant.mw * (scenario === 'live' ? 0.26 : 0.34);
    const stressBoost = scenario === 'live' ? 1 : 1.08 + 0.18 * Math.min(1, storyHour / 72);
    gasTarget.set(plant.id, Math.min(plant.mw, Math.max(floor, share * stressBoost)));
  }

  const rankedUtilities = utilities
    .filter((utility) => utility.demandMw > 0.4)
    .sort((a, b) => b.demandMw - a.demandMw);
  const flowUtilities = new Set(rankedUtilities.slice(0, 72).map((utility) => utility.id));

  const plantToUtilities = new Map<string, string[]>();
  const utilityToPlants = new Map<string, string[]>();
  const plantPull = new Map<string, number>();
  const assignments: { plant: PowerPlant; utility: UtilityDemand; mw: number }[] = [];

  for (const utility of rankedUtilities) {
    const candidates = nearbyPlants(plantIndex, utility.lon, utility.lat, utility.demandMw > 800 ? 18 : 12);
    const scored = (candidates.length ? candidates : plants.slice(0, 8))
      .map((plant) => ({ plant, score: plantScore(plant, utility, graph, searches, utilityNodes) }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 4);
    const weights = scored.map((item, index) => {
      const merit = item.plant.fuel === 'gas' ? 0.72 : item.plant.fuel === 'solar' ? 0.9 : 1.15;
      return merit / (0.18 + item.score) / (index + 1);
    });
    const total = weights.reduce((sum, value) => sum + value, 0) || 1;
    const chosen: string[] = [];
    scored.forEach((item, index) => {
      const mw = utility.demandMw * (weights[index] / total);
      if (mw < 0.8) return;
      assignments.push({ plant: item.plant, utility, mw });
      chosen.push(item.plant.id);
      plantPull.set(item.plant.id, (plantPull.get(item.plant.id) ?? 0) + mw);
      const served = plantToUtilities.get(item.plant.id) ?? [];
      if (!served.includes(utility.id)) served.push(utility.id);
      plantToUtilities.set(item.plant.id, served);
    });
    utilityToPlants.set(utility.id, chosen);
  }

  const dispatched: PlantDispatch[] = plants.map((plant) => {
    const pullMw = plantPull.get(plant.id) ?? 0;
    let outputMw = resource.get(plant.id) ?? plant.mw * 0.5;
    if (plant.fuel === 'gas') {
      const target = gasTarget.get(plant.id) ?? plant.mw * 0.3;
      const pulled = Math.min(plant.mw, Math.max(target, pullMw * 0.92));
      outputMw = pulled;
    } else if (plant.fuel === 'nuclear' || plant.fuel === 'hydro') {
      outputMw = Math.min(plant.mw, outputMw);
    } else {
      outputMw = Math.min(plant.mw, Math.max(outputMw, Math.min(plant.mw * 0.08, pullMw)));
    }
    return {
      ...plant,
      outputMw: Math.round(outputMw),
      pullMw: Math.round(pullMw),
      servedUtilityIds: plantToUtilities.get(plant.id) ?? [],
    };
  });

  const outputById = new Map(dispatched.map((plant) => [plant.id, plant.outputMw]));
  const journeys: FlowJourney[] = [];
  const corridorMw = new Map<string, number>();
  const utilityCorridors = new Map<string, string[]>();
  const plantCorridors = new Map<string, string[]>();

  const addCorridor = (map: Map<string, string[]>, key: string, edgeId: string) => {
    const list = map.get(key) ?? [];
    if (!list.includes(edgeId)) list.push(edgeId);
    map.set(key, list);
  };

  const plantAssigned = new Map<string, number>();
  for (const assignment of assignments) {
    plantAssigned.set(assignment.plant.id, (plantAssigned.get(assignment.plant.id) ?? 0) + assignment.mw);
  }

  for (const assignment of assignments) {
    if (!flowUtilities.has(assignment.utility.id)) continue;
    const plant = assignment.plant;
    const utility = assignment.utility;
    const plantIndex = plants.findIndex((item) => item.id === plant.id);
    const route = graph?.routes[plantIndex];
    const search = graph && route ? ensureSearch(searches, graph, plant, plantIndex) : undefined;
    let path: Coord[] = curve([plant.lon, plant.lat], [utility.lon, utility.lat], 0.1, 10);
    let edgeIds: string[] = [];
    if (graph && route && search && graph.nodes.length) {
      const target = utilityNodes.get(utility.id) ?? nearestNode(graph.nodes, [utility.lon, utility.lat], graph.index);
      const walked = pathFromSearch(graph, search, route.entry, target);
      if (walked.coords.length > 1) {
        const sink = curve(
          walked.coords[walked.coords.length - 1],
          [utility.lon, utility.lat],
          0.1,
          6,
        );
        path = [...route.feeder, ...walked.coords.slice(1), ...sink.slice(1)];
        edgeIds = walked.edgeIds;
      }
    }
    const budget = outputById.get(plant.id) ?? assignment.mw;
    const assigned = Math.max(assignment.mw, plantAssigned.get(plant.id) ?? assignment.mw);
    const mw = assignment.mw * Math.min(1, budget / assigned);
    journeys.push({
      plantId: plant.id,
      utilityId: utility.id,
      path,
      mw,
      edgeIds,
    });
    for (const edgeId of edgeIds) {
      corridorMw.set(edgeId, (corridorMw.get(edgeId) ?? 0) + mw);
      addCorridor(utilityCorridors, utility.id, edgeId);
      addCorridor(plantCorridors, plant.id, edgeId);
    }
  }

  const corridorCongestion = new Map<string, number>();
  if (graph) {
    for (const edge of graph.edges) {
      const load = corridorMw.get(edge.id) ?? 0;
      corridorCongestion.set(edge.id, Math.max(0, Math.min(1, load / voltageCapacity(edge.voltage))));
    }
  }

  return {
    plants: dispatched,
    journeys,
    plantToUtilities,
    utilityToPlants,
    corridorMw,
    corridorCongestion,
    utilityCorridors,
    plantCorridors,
  };
}

export function fuelMerit(fuel: Fuel) {
  if (fuel === 'nuclear' || fuel === 'hydro' || fuel === 'coal') return 'Baseload';
  if (fuel === 'solar' || fuel === 'wind') return 'Variable';
  return 'Peaker / load-following';
}
