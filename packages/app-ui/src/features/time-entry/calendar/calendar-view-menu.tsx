import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";

import { useActionRunner } from "#action/action-runner.tsx";
import {
  useRegisterActionSubmenu,
  useRegisterSectionActions,
} from "#action/registered-actions.ts";
import {
  CalendarDayCount,
  calendarDayCountAtom,
} from "#atoms/device-settings.ts";

import {
  calendarDayCountSubmenu,
  calendarViewActions,
  setCalendarDayCountAction,
  showCalendarDayAction,
  showCalendarWeekAction,
} from "./calendar-view-actions.ts";

export function CalendarViewMenu() {
  const dayCount = useAtomValue(calendarDayCountAtom);
  const actionRunner = useActionRunner();
  useRegisterSectionActions("navigation", calendarViewActions);
  useRegisterActionSubmenu("navigation", calendarDayCountSubmenu);

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button size="icon-sm" variant="ghost" aria-label="Calendar view">
            <Icons.DotsVertical />
          </Button>
        }
      />
      <MenuContent align="end">
        <MenuRadioGroup
          value={dayCount}
          onValueChange={(nextDayCount: CalendarDayCount) => {
            actionRunner.run(
              nextDayCount === 1
                ? showCalendarDayAction
                : showCalendarWeekAction,
              undefined
            );
          }}
        >
          <MenuRadioItem value={1} closeOnClick={true}>
            Day view
          </MenuRadioItem>
          <MenuRadioItem value={7} closeOnClick={true}>
            Week view
          </MenuRadioItem>
        </MenuRadioGroup>
        <MenuSubmenu>
          <MenuSubmenuTrigger>Display number of days</MenuSubmenuTrigger>
          <MenuSubmenuContent>
            <MenuRadioGroup
              value={dayCount}
              onValueChange={(nextDayCount: CalendarDayCount) => {
                actionRunner.run(setCalendarDayCountAction, nextDayCount);
              }}
            >
              {CalendarDayCount.literals.map((count) => (
                <MenuRadioItem key={count} value={count} closeOnClick={true}>
                  {count}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubmenuContent>
        </MenuSubmenu>
      </MenuContent>
    </Menu>
  );
}
