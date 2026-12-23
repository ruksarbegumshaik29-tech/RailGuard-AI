import type { StationJourneyPoint, TrainRecord } from "../types";

export interface ParsedTrainInfo {
  id: string;
  number: string;
  shortName: string;
  displayName: string;
  serviceType: string;
  priority: number;
  departureTime: string;
  assumedPassengers: number;
}

export type TrainDelayStatus = "On Time" | "Delayed" | "Severely Delayed";

export function parseTrainRecord(train: TrainRecord): ParsedTrainInfo {
  const numMatch = train.name.match(/^(\d{4,6})\s+(.+)$/);
  const number = numMatch ? numMatch[1] : train.id.split("_")[0];
  const rawName = numMatch ? numMatch[2] : train.name;
  const shortName = rawName.replace(/\s*\(Simulated\)\s*/i, "").trim();

  return {
    id: train.id,
    number,
    shortName,
    displayName: `${number} ${shortName}`,
    serviceType: train.service_type,
    priority: train.priority,
    departureTime: train.departure_time,
    assumedPassengers: train.assumed_passengers,
  };
}

export function getTrainStatusFromDelay(delayMin: number): TrainDelayStatus {
  if (delayMin >= 20) return "Severely Delayed";
  if (delayMin > 2) return "Delayed";
  return "On Time";
}

export function getDelaySeverityLabel(delayMin: number): "Low / On Time" | "Moderate" | "High / Severe" {
  if (delayMin >= 20) return "High / Severe";
  if (delayMin > 5) return "Moderate";
  return "Low / On Time";
}

export interface TrainPositionSnapshot {
  currentStation: StationJourneyPoint;
  nextStation: StationJourneyPoint | null;
  destinationStation: StationJourneyPoint;
  currentIndex: number;
  currentDelayMin: number;
  predictedNextDelayMin: number;
  destinationDelayMin: number;
  totalDelayAbsorbedMin: number;
  recoveryStationsCount: number;
  recoveryStationsTotal: number;
  status: TrainDelayStatus;
}

/**
 * Derive current simulated station, next station, and delay snapshot
 * directly from backend journey output (never hardcoded).
 */
export function getTrainPositionSnapshot(
  journey: StationJourneyPoint[],
  originStationCode?: string,
  overrideIndex?: number | null
): TrainPositionSnapshot | null {
  if (!journey.length) return null;

  let currentIndex = -1;
  if (typeof overrideIndex === "number" && overrideIndex >= 0 && overrideIndex < journey.length) {
    currentIndex = overrideIndex;
  } else if (originStationCode) {
    currentIndex = journey.findIndex((p) => p.station_code === originStationCode);
  }
  if (currentIndex === -1) {
    currentIndex = journey.findIndex((p) => p.predicted_delay_min > 0);
  }
  if (currentIndex === -1) {
    currentIndex = 0;
  }

  const currentStation = journey[currentIndex];
  const nextStation = currentIndex < journey.length - 1 ? journey[currentIndex + 1] : null;
  const destinationStation = journey[journey.length - 1];

  const currentDelayMin = currentStation.predicted_delay_min;
  const predictedNextDelayMin = nextStation ? nextStation.predicted_delay_min : currentDelayMin;
  const destinationDelayMin = destinationStation.predicted_delay_min;
  const totalDelayAbsorbedMin =
    Math.round(journey.reduce((acc, p) => acc + p.recovery_amount_min, 0) * 10) / 10;
  const recoveryStationsCount = journey.filter((p) => p.recovery_amount_min > 0).length;

  return {
    currentStation,
    nextStation,
    destinationStation,
    currentIndex,
    currentDelayMin,
    predictedNextDelayMin,
    destinationDelayMin,
    totalDelayAbsorbedMin,
    recoveryStationsCount,
    recoveryStationsTotal: journey.length,
    status: getTrainStatusFromDelay(currentDelayMin),
  };
}
