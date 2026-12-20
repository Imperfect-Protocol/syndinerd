import { ASSETS } from "../../../buildings/registry";
import { settleDay, type Ledger, type SupplyLine } from "../ledger";
import type { People } from "../people";
import type { EconomyState, MallSupply, MarketSupply } from "../state";

/** Composes the day's settlement from the town's facts — the one
 *  arithmetic the reply, status report and simulation all quote. */
export class LedgerComposer {
  constructor(private readonly people: People) {}

  compose(
    state: EconomyState,
    supply: ReadonlyMap<number, MarketSupply>,
    roadSquares: number,
    mallSupply: ReadonlyMap<number, MallSupply> = new Map()
  ): Ledger {
    const lines = this.supplyLines(supply);
    const suppliedMalls = [...mallSupply.values()].filter((s) => s.factory).length;
    return settleDay({
      ...this.baseInput(state, roadSquares),
      supply: lines,
      malls: suppliedMalls,
      ...this.leisureInput(state),
      ...this.waterfrontInput(state),
    });
  }

  private supplyLines(supply: ReadonlyMap<number, MarketSupply>): SupplyLine[] {
    return [...supply.values()]
      .filter((s) => s.dock && s.yard)
      .map((s) => ({ dockDist: s.dockDist, yardDist: s.yardDist }));
  }

  private baseInput(state: EconomyState, roadSquares: number) {
    return {
      population: this.people.population(),
      people: state.people,
      roadSquares,
      fish: state.fish,
      upkeep: state.buildings.reduce((sum, b) => sum + ASSETS[b.kind].upkeep, 0),
      marketSells: ASSETS.market.sells ?? 0,
      stores: this.people.yardStores(),
      grain: this.people.completeCount("farm") * (ASSETS.farm.grain ?? 0),
      factories: this.people.completeCount("factory"),
      grainPerFactory: ASSETS.factory.converts ?? 0,
      mallSells: ASSETS.shopping_mall.sells ?? 0,
    };
  }

  private leisureInput(state: EconomyState) {
    return {
      cinemas: this.people.completeCount("cinema"),
      cinemaRate: ASSETS.cinema.leisure ?? 0,
      cinemaCap: ASSETS.cinema.leisureCap ?? 0,
      stadiums: this.people.completeCount("stadium"),
      stadiumRate: ASSETS.stadium.leisure ?? 0,
    };
  }

  private waterfrontInput(state: EconomyState) {
    return {
      touristShips: this.people.completeCount("tourist_ship"),
      tourismRate: ASSETS.tourist_ship.tourism ?? 0,
      carMechanics: this.people.completeCount("car_mechanic"),
      mechanicRate: ASSETS.car_mechanic.repairs ?? 0,
      hasCompleteCarPark: this.people.completeCount("car_park") > 0,
    };
  }
}
