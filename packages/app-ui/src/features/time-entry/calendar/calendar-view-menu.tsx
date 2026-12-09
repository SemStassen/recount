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
import { useRegisterSectionItems } from "#action/registered-actions.ts";
import {
  CalendarDayCount,
  calendarDayCountAtom,
} from "#atoms/device-settings.ts";

import {
  calendarDayCountSubmenu,
  calendarViewItems,
  setCalendarDayCountAction,
  showCalendarDayViewAction,
  showCalendarWeekViewAction,
} from "./calendar-view-actions.ts";

export function CalendarViewMenu() {
  const dayCount = useAtomValue(calendarDayCountAtom);
  const actionRunner = useActionRunner();
  useRegisterSectionItems("navigation", calendarViewItems);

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
                ? showCalendarDayViewAction
                : showCalendarWeekViewAction,
              undefined
            );
          }}
        >
          <MenuRadioItem value={1} closeOnClick={true}>
            {showCalendarDayViewAction.label(undefined).short}
          </MenuRadioItem>
          <MenuRadioItem value={7} closeOnClick={true}>
            {showCalendarWeekViewAction.label(undefined).short}
          </MenuRadioItem>
        </MenuRadioGroup>
        <MenuSubmenu>
          <MenuSubmenuTrigger>
            {calendarDayCountSubmenu.title}
          </MenuSubmenuTrigger>
          <MenuSubmenuContent>
            <MenuRadioGroup
              value={dayCount}
              onValueChange={(nextDayCount: CalendarDayCount) => {
                actionRunner.run(setCalendarDayCountAction, nextDayCount);
              }}
            >
              {CalendarDayCount.literals.map((count) => (
                <MenuRadioItem key={count} value={count} closeOnClick={true}>
                  {setCalendarDayCountAction.label(count).short}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubmenuContent>
        </MenuSubmenu>
      </MenuContent>
    </Menu>
  );
}
