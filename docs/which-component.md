# Which component

Pick a component by what it does, never by how it looks. Each look is available on the right one:
a `Link` can look like a button, and a `Button` can look like a link.

## Going somewhere, doing something

| The job                                                            | Use                               | Not                                    |
| ------------------------------------------------------------------ | --------------------------------- | -------------------------------------- |
| Go to a page, a site, a phone number                               | `Link` (`external` for a new tab) | `Button`, a bare `<a>`                 |
| Do something on this screen                                        | `Button`                          | `Link` with an `onClick`               |
| An action shown only as an icon, with a hint                       | `Button` with `iconOnly`          | A tooltip of your own                  |
| A short list of actions behind one button                          | `Menu`                            | `Popover`, `Select`                    |
| One of a few choices that applies at once, behind a toolbar button | `Menu` with `Menu.RadioItem` rows | `Select`, `ToggleGroup`                |
| The atlas's own language                                           | `LanguageMenu`                    | `LanguagePicker`, a `Menu` of your own |

## Asking for an answer

Every input sits in an `InputField`, which gives it its label, help and error.

| The job                                         | Use                                        | Not                              |
| ----------------------------------------------- | ------------------------------------------ | -------------------------------- |
| A line of text                                  | `Input`                                    |                                  |
| Several lines of text                           | `Textarea`                                 |                                  |
| One of many choices                             | `Select`                                   | `Menu`                           |
| One of a few choices, each explained            | `RadioGroup`                               | `ToggleGroup`                    |
| One or several of a few short choices, in a row | `ToggleGroup`                              | `RadioGroup`, a row of `Button`s |
| Yes or no, sent with a form                     | `Checkbox`                                 | `Switch`                         |
| On or off, applied at once                      | `Switch`                                   | `Checkbox`                       |
| One or several languages                        | `LanguagePicker`                           | A list of `Checkbox`es           |
| A place on the map                              | `MapSearch`, then `PinMap` to move the pin | `Input`                          |

## Showing something over or beside the page

| The job                                   | Use          | Not                 |
| ----------------------------------------- | ------------ | ------------------- |
| A page of the atlas, with its own address | `Drawer`     | `Modal`             |
| A question that blocks until answered     | `Modal`      | `Drawer`, `Popover` |
| A free panel anchored to a control        | `Popover`    | `Menu`              |
| More detail under a row, opened on demand | `Disclosure` | `Modal`             |

## Saying what happened

| The job                                     | Use                                       | Not                                |
| ------------------------------------------- | ----------------------------------------- | ---------------------------------- |
| A message, with its next steps in `actions` | `Alert`                                   | Buttons under a paragraph          |
| Nothing to show, or a read that failed      | `FallbackAlert`                           | An `Alert` with wording of its own |
| A failure that was thrown                   | `ErrorFallback` in a `ResetErrorBoundary` | `FallbackAlert`                    |
| Waiting for a page                          | `Skeleton`                                | `Spinner`                          |
| Waiting for one small part                  | `Spinner`                                 | `Skeleton`                         |
| A control that is busy                      | `Button` with `loading`                   | A `Spinner` beside it              |

## Lists and classes

| The job                                 | Use                         | Not                         |
| --------------------------------------- | --------------------------- | --------------------------- |
| A list of rows                          | `List` with `ListItem` rows | A `<ul>` of your own        |
| A class in a list, or boxed on a page   | `EventCard`                 | `ListItem`                  |
| A class's when and where, on its page   | `EventFacts`                | `EventCard`                 |
| Only the when, or only the where        | `EventWhen`, `EventWhere`   | `EventFacts`                |
| A tag of a word or two                  | `Chip`                      | A `Button` with `size="xs"` |
| A class's type, languages and "Today"   | `EventChips`                | `Chip`s of your own         |
| The filters that are on, each removable | `ActiveFilterChips`         | `Chip`s of your own         |
| Labelled lines, each with an action     | `SummaryList`               | `List`                      |

## Filters

| The job                                  | Use             | Not             |
| ---------------------------------------- | --------------- | --------------- |
| The filters as buttons, beside the map   | `FilterMenus`   | `SearchFilters` |
| The filters as a form, in their own page | `SearchFilters` | `FilterMenus`   |
