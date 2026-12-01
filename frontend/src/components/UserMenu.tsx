import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { useSession } from '../auth/SessionProvider'
import { displayName, personInitials } from '../lib/format'
import { chooseTheme, currentChoice, type ThemeChoice } from '../lib/theme'

const THEMES: { choice: ThemeChoice; name: string; icon: typeof Sun }[] = [
  { choice: 'light', name: 'Light', icon: Sun },
  { choice: 'dark', name: 'Dark', icon: Moon },
  { choice: 'system', name: 'System', icon: Monitor },
]

const item =
  'flex cursor-pointer items-center gap-2.5 px-4 py-1.5 text-[14px] outline-none select-none data-[highlighted]:bg-soft'

/**
 * The menu under the signed-in person's initials, at the far right of the band (spec 3.15, 4.7):
 * who's signed in, the theme, and signing out. Radix gives it the keyboard and the roles.
 */
export function UserMenu() {
  const { person, signOut } = useSession()
  const [choice, setChoice] = useState<ThemeChoice>(currentChoice)
  const name = displayName(person)

  const choose = (value: string) => {
    const chosen = THEMES.find((theme) => theme.choice === value)?.choice ?? 'light'
    chooseTheme(chosen)
    setChoice(chosen)
  }

  return (
    // Not modal: a menu needn't lock the page's scrolling, which hid the scrollbar and shifted the page.
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Menu for ${name}`}
        className="grid size-8 shrink-0 place-items-center rounded-full bg-band-field text-[12px] font-semibold text-ink-on-dark transition hover:bg-band-field-hover focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none data-[state=open]:bg-band-field-hover"
      >
        {personInitials(person)}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-40 w-[240px] rounded-card bg-raised py-2 text-ink shadow-lift"
        >
          <div className="px-4 pt-1 pb-2">
            {person.full_name?.trim() && <p className="m-0 truncate text-[14px] font-semibold">{name}</p>}
            <p className="m-0 truncate text-[12px] text-ink-muted">{person.email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-hair" />
          <DropdownMenu.Label className="px-4 pt-1.5 pb-1 text-[12px] font-medium text-ink-muted">
            Theme
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup aria-label="Theme" value={choice} onValueChange={choose}>
            {THEMES.map(({ choice: value, name: label, icon: Icon }) => (
              <DropdownMenu.RadioItem key={value} value={value} className={item}>
                <Icon size={15} aria-hidden="true" />
                {label}
                <DropdownMenu.ItemIndicator className="ml-auto text-primary-text">
                  <Check size={15} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="my-1 h-px bg-hair" />
          <DropdownMenu.Item className={item} onSelect={() => void signOut()}>
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
