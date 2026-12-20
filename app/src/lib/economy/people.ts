/** The town's people ledger, wired from its single-responsibility parts. */
import { ConstructionClock } from "./construction-clock";
import { HomeCapacities } from "./people/home-capacities";
import { MallSupplyPlanner } from "./people/mall-supply";
import { MarketSupplyPlanner } from "./people/market-supply";
import { People } from "./people/people";
import { SettlerPlanner } from "./people/settler-planner";
import { WelfareLedger } from "./people/welfare-ledger";
import type { Plot } from "./placement/plot";
import type { RoadPlanner } from "./placement/road";

export { People } from "./people/people";

export function createPeople(plot: Plot, roads: RoadPlanner): People {
  const clock = new ConstructionClock(plot.state);
  const welfare = new WelfareLedger(plot, clock);
  const homes = new HomeCapacities(plot, clock, welfare);
  return new People(
    plot,
    clock,
    welfare,
    homes,
    new SettlerPlanner(plot, clock, homes, roads),
    new MarketSupplyPlanner(plot, clock, roads),
    new MallSupplyPlanner(plot, clock, roads),
    roads
  );
}
