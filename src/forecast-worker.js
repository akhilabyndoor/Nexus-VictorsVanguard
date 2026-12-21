import { assessCollisionAndPrevention } from './collision.js';

// Every pair is evaluated by the existing Phase 4 engine. Only the data actually
// consumed by the UI is transferred back to avoid copying thousands of records.
self.onmessage = ({data}) => {
  try {
    const result = assessCollisionAndPrevention(data.universes, data.time, data.options);
    const {time,horizonSeconds,universeRisk,predictedCollisions,activeCollisions,preventionPlan} = result;
    self.postMessage({evaluatedPairs:result.pairPredictions.length,time,horizonSeconds,universeRisk,predictedCollisions,activeCollisions,preventionPlan,
      pairPredictions:result.pairPredictions.slice(0,8),executedActions:[]});
  } catch(error) {
    self.postMessage({error:String(error)});
  }
};
