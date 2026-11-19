import { useAtom } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectValue,
  SelectItemIndicator,
} from "@recount/ui/select";

import { themePreferenceAtom } from "#atoms/device-settings.ts";
import type { ThemePreference } from "#atoms/device-settings.ts";

const themeItems: ReadonlyArray<{
  Icon: typeof Icons.Sun;
  label: string;
  value: ThemePreference;
}> = [
  { Icon: Icons.Sun, label: "Light", value: "light" },
  { Icon: Icons.Moon, label: "Dark", value: "dark" },
  { Icon: Icons.Computer, label: "System", value: "system" },
];

export function ThemeSelect() {
  const [theme, setTheme] = useAtom(themePreferenceAtom);

  return (
    <Select
      items={themeItems}
      value={theme}
      onValueChange={(value) => {
        if (value !== null) {
          setTheme(value);
        }
      }}
    >
      <SelectTrigger aria-label="Theme">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {themeItems.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <item.Icon />
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
