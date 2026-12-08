export type InteractionState =
  | 'idleOverview'
  | 'hoverBillboard'
  | 'hoverCabin'
  | 'hoverCampfire'
  | 'hoverIntroduction'
  | 'hoverChasing50'
  | 'transitioning'
  | 'billboardCloseup'
  | 'cabinCloseup'
  | 'dartboardCloseup'
  | 'campfireCloseup'
  | 'introductionCloseup'
  | 'chasing50Closeup';

export type InteractiveTarget = 'billboard' | 'cabin' | 'campfire' | 'introduction' | 'chasing50';
