/** Everything a command handler may read or change: the plot (terrain +
 *  ledger + bitmaps), the placement modules, the people ledger and God's
 *  thin settlement composition. Handlers never touch God itself. */
import type { Ledger } from "../ledger";
import type { MallSupply, MarketSupply } from "../state";
import type { Facing } from "../placement/facing";
import type { People } from "../people";
import type { Plaza } from "../placement/plaza";
import type { Plot } from "../placement/plot";
import type { RoadPlanner } from "../placement/road";
import type { SpotFinder } from "../placement/spot-finder";
import type { SpotValidator } from "../placement/spot-validator";

export interface CommandContext {
  readonly plot: Plot;
  readonly validator: SpotValidator;
  readonly plaza: Plaza;
  readonly road: RoadPlanner;
  readonly facing: Facing;
  readonly finder: SpotFinder;
  readonly people: People;
  /** The day's settlement — God's thin composition over settleDay. */
  ledger(
    supply: ReadonlyMap<number, MarketSupply>,
    roadSquares: number,
    mallSupply?: ReadonlyMap<number, MallSupply>
  ): Ledger;
}
