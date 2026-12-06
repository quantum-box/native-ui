import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { Button } from '../basics/button'
import { Field } from './field'
import { SecretInput } from './secret-input'

const meta = {
	title: '入力/SecretInput',
	id: 'secret-input',
	component: SecretInput,
	args: {
		value: '',
		onValueChange: () => {},
	},
	decorators: [
		Story => (
			<div className='w-80'>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SecretInput>

export default meta
type Story = StoryObj<typeof meta>

const validate = (value: string) =>
	/^pmt_(live|test)_/.test(value)
		? null
		: 'pmt_live_ か pmt_test_ で始まる文字列を貼り付けてください'

/** 初めて貼り付けるとき。伏せ字で、目のボタンで見せられる */
export const Default: Story = {
	render: () => {
		const [value, setValue] = useState('')
		return (
			<Field
				label='アクセストークン'
				description='発行したトークンを貼り付けてください。'
			>
				<SecretInput
					formatHint='pmt_live_'
					value={value}
					onValueChange={setValue}
				/>
			</Field>
		)
	},
}

/** 形を確かめる。欄を離れると誤りが出て、直るまで送れない */
export const WithFormatCheck: Story = {
	render: () => {
		const [value, setValue] = useState('abc')
		return (
			<Field label='アクセストークン'>
				<SecretInput
					formatHint='pmt_live_'
					validate={validate}
					value={value}
					onValueChange={setValue}
				/>
			</Field>
		)
	},
}

/** 保存済み。値は出さず、末尾だけを出す。「置き換える」で空の欄が開く */
export const Saved: Story = {
	render: () => {
		const [value, setValue] = useState('')
		return (
			<Field label='アクセストークン'>
				<SecretInput savedHint='1a2b' value={value} onValueChange={setValue} />
			</Field>
		)
	},
}

/** 送ってうまく保存できたら、呼ぶ側が値を消す。保存済みの手がかりに変わる */
export const SubmitAndClear: Story = {
	render: () => {
		const [value, setValue] = useState('')
		const [hint, setHint] = useState<string | undefined>()
		return (
			<form
				className='grid gap-3'
				onSubmit={event => {
					event.preventDefault()
					setHint(value.slice(-4))
					setValue('')
				}}
			>
				<Field label='Webhook の秘密の値'>
					<SecretInput
						required
						savedHint={hint}
						value={value}
						onValueChange={setValue}
					/>
				</Field>
				<div>
					<Button type='submit' variant='primary' disabled={!value}>
						保存
					</Button>
				</div>
			</form>
		)
	},
}

/** トークンを 1Password に預けている人向けに、パスワード管理ソフトを許す */
export const AllowPasswordManager: Story = {
	render: () => {
		const [value, setValue] = useState('')
		return (
			<Field label='API キー'>
				<SecretInput
					allowPasswordManager
					value={value}
					onValueChange={setValue}
				/>
			</Field>
		)
	},
}

export const Disabled: Story = {
	args: { disabled: true },
}
