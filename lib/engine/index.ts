/**
 * Engine registry: templateId -> calculator. Adding template #6 means adding
 * one calculator module here plus its schema/prompts in lib/agents/.
 */

import { simulateSCorpElection, type SCorpElectionParams } from "./sCorpElection";
import { simulateHiringDecision, type HiringDecisionParams } from "./hiringDecision";
import {
  simulateEquipmentPurchase,
  type EquipmentPurchaseParams,
} from "./equipmentPurchase";
import { simulatePriceIncrease, type PriceIncreaseParams } from "./priceIncrease";
import { simulateFreeForm, type FreeFormParams } from "./freeForm";
import type { EngineOutput, TemplateId } from "./types";

export type TemplateParams = {
  scorp_election: SCorpElectionParams;
  hiring: HiringDecisionParams;
  equipment_purchase: EquipmentPurchaseParams;
  price_increase: PriceIncreaseParams;
  free_form: FreeFormParams;
};

const calculators: {
  [K in TemplateId]: (params: TemplateParams[K]) => EngineOutput;
} = {
  scorp_election: simulateSCorpElection,
  hiring: simulateHiringDecision,
  equipment_purchase: simulateEquipmentPurchase,
  price_increase: simulatePriceIncrease,
  free_form: simulateFreeForm,
};

export function runEngine<K extends TemplateId>(
  templateId: K,
  params: TemplateParams[K]
): EngineOutput {
  return calculators[templateId](params);
}

export * from "./types";
export {
  simulateSCorpElection,
  simulateHiringDecision,
  simulateEquipmentPurchase,
  simulatePriceIncrease,
  simulateFreeForm,
};
export type {
  SCorpElectionParams,
  HiringDecisionParams,
  EquipmentPurchaseParams,
  PriceIncreaseParams,
  FreeFormParams,
};
