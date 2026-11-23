import { useAtom } from "@effect/atom-react";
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

import {
  CalendarDayCount,
  calendarDayCountAtom,
} from "#atoms/device-settings.ts";

export function CalendarViewMenu() {
  const [dayCount, setDayCount] = useAtom(calendarDayCountAtom);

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
            setDayCount(nextDayCount);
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
                setDayCount(nextDayCount);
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
