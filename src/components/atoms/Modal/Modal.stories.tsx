import type { Meta, StoryObj } from '@storybook/react-vite'

import { useArgs } from 'storybook/preview-api'

import { Button } from '@/components/atoms/Button'
import { Input } from '@/components/atoms/Input'
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalFooter,
} from '@/components/atoms/Modal/Modal'
import { InputField } from '@/components/molecules/InputField'
import { OWN_FRAME_STORY } from '@/storybook'

const meta = {
  component: Modal,
  args: {
    open: false,
    onOpenChange: () => {},
    children: (
      <ModalContent title="Report a problem">
        <ModalBody>
          <div className="py-2">
            <InputField label="Name">
              <Input autoComplete="name" />
            </InputField>
          </div>
        </ModalBody>
        <ModalFooter>
          <ModalClose>
            <Button color="primary" variant="flat">
              Send
            </Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    ),
  },
  // The trigger belongs to the story: `open` is the caller's state.
  render: function Render(args) {
    const [, updateArgs] = useArgs()

    return (
      <>
        <Button variant="flat" onClick={() => updateArgs({ open: true })}>
          Report a problem
        </Button>
        <Modal {...args} onOpenChange={(open) => updateArgs({ open })} />
      </>
    )
  },
} satisfies Meta<typeof Modal>

export default meta

type Story = StoryObj<typeof meta>

/**
 * The report-an-issue dialog: a field the dialog starts in, not on the ×, and one action. On a
 * touch-only screen the dialog itself takes focus instead, so the keyboard does not rise unasked.
 */
export const Default: Story = {}

/** The dialog already open; its close button, Escape and the Send button all dismiss it. */
export const Open: Story = { parameters: { ...OWN_FRAME_STORY }, args: { open: true } }
