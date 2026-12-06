// @vitest-environment jsdom
import { type ReactNode, act, createRef, useState } from 'react'
import { type Root, createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Field } from './field'
import {
	SecretInput,
	type SecretInputProps,
	normalizeSecret,
} from './secret-input'

// 秘密の値の欄（SecretInput）。伏せ字・覚えさせない属性・保存済みの出し方・
// 貼り付けの空白の取り除き・形の確かめ・値を DOM に書かないことを確かめる。

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root | undefined
afterEach(async () => {
	await act(async () => root?.unmount())
	root = undefined
	document.body.innerHTML = ''
})
async function render(node: ReactNode) {
	const el = document.createElement('div')
	document.body.appendChild(el)
	root = createRoot(el)
	await act(async () => root?.render(node))
	return el
}
/** React に届くように、欄の文字を変える */
async function type(input: HTMLInputElement, text: string) {
	const setter = Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		'value',
	)?.set
	await act(async () => {
		setter?.call(input, text)
		input.dispatchEvent(new Event('input', { bubbles: true }))
	})
}
async function click(el: Element | null | undefined) {
	await act(async () => {
		;(el as HTMLElement).click()
	})
}
function button(el: HTMLElement, name: string) {
	return Array.from(el.querySelectorAll('button')).find(
		b => b.textContent === name || b.getAttribute('aria-label') === name,
	)
}

/** 値を自分で持つ欄。props は SecretInput にそのまま渡す */
function Controlled(
	props: Partial<SecretInputProps> & { onChangeSpy?: (v: string) => void },
) {
	const { onChangeSpy, ...rest } = props
	const [value, setValue] = useState(props.value ?? '')
	return (
		<SecretInput
			{...rest}
			value={value}
			onValueChange={next => {
				onChangeSpy?.(next)
				setValue(next)
			}}
		/>
	)
}

describe('normalizeSecret', () => {
	it('前後の空白と、中の改行を取り除く', () => {
		expect(normalizeSecret('  pmt_live_abc\r\n')).toBe('pmt_live_abc')
		expect(normalizeSecret('pmt_live_\nabc')).toBe('pmt_live_abc')
		expect(normalizeSecret('\tabc def ')).toBe('abc def')
	})
})

describe('SecretInput', () => {
	it('初めは伏せ字で、目のボタンで見せる・隠すを切り替える', async () => {
		const el = await render(<Controlled value='pmt_live_abc' />)
		const input = el.querySelector('input') as HTMLInputElement
		expect(input.type).toBe('password')
		const toggle = button(el, '値を表示する')
		expect(toggle?.getAttribute('aria-pressed')).toBe('false')
		expect(toggle?.getAttribute('aria-controls')).toBe(input.id)
		await click(toggle)
		expect(input.type).toBe('text')
		expect(button(el, '値を隠す')?.getAttribute('aria-pressed')).toBe('true')
		await click(button(el, '値を隠す'))
		expect(input.type).toBe('password')
	})

	it('ブラウザとパスワード管理ソフトに覚えさせない属性を付ける', async () => {
		const el = await render(<Controlled />)
		const input = el.querySelector('input') as HTMLInputElement
		expect(input.getAttribute('autocomplete')).toBe('off')
		expect(input.getAttribute('autocorrect')).toBe('off')
		expect(input.getAttribute('autocapitalize')).toBe('off')
		expect(input.getAttribute('spellcheck')).toBe('false')
		expect(input.getAttribute('data-1p-ignore')).toBe('true')
		expect(input.getAttribute('data-lpignore')).toBe('true')
		expect(input.getAttribute('data-bwignore')).toBe('true')
	})

	it('allowPasswordManager なら、パスワード管理ソフトを止める属性を付けない', async () => {
		const el = await render(<Controlled allowPasswordManager />)
		const input = el.querySelector('input') as HTMLInputElement
		expect(input.hasAttribute('data-1p-ignore')).toBe(false)
		expect(input.hasAttribute('data-lpignore')).toBe(false)
		expect(input.getAttribute('autocomplete')).toBe('off')
	})

	it('貼り付けた値の前後の空白と改行を取り除いて渡す', async () => {
		const spy = vi.fn()
		const el = await render(<Controlled onChangeSpy={spy} />)
		const input = el.querySelector('input') as HTMLInputElement
		await type(input, '  pmt_live_abc123\n')
		expect(spy).toHaveBeenLastCalledWith('pmt_live_abc123')
		expect(input.value).toBe('pmt_live_abc123')
	})

	it('値を value 属性にも、ほかの所にも書かない', async () => {
		const secret = 'pmt_live_supersecret987'
		const el = await render(<Controlled />)
		const input = el.querySelector('input') as HTMLInputElement
		await type(input, secret)
		await click(button(el, '値を表示する'))
		expect(input.value).toBe(secret)
		expect(input.hasAttribute('value')).toBe(false)
		expect(document.body.innerHTML).not.toContain(secret)
	})

	it('値が空に戻ると、伏せ字に戻る（送り終えたあとに消す）', async () => {
		function Form() {
			const [value, setValue] = useState('')
			return (
				<form
					onSubmit={event => {
						event.preventDefault()
						setValue('')
					}}
				>
					<SecretInput value={value} onValueChange={setValue} />
					<button type='submit'>つなぐ</button>
				</form>
			)
		}
		const el = await render(<Form />)
		const input = el.querySelector('input') as HTMLInputElement
		await type(input, 'pmt_test_abc')
		await click(button(el, '値を表示する'))
		expect(input.type).toBe('text')
		await act(async () => {
			el.querySelector('form')?.requestSubmit()
		})
		expect(input.value).toBe('')
		expect(input.type).toBe('password')
	})

	it('formatHint から placeholder を作る', async () => {
		const el = await render(<Controlled formatHint='pmt_live_' />)
		expect(el.querySelector('input')?.placeholder).toBe('pmt_live_…')
	})

	it('形の誤りは欄を離れたあとに出し、直るまでフォームを送れない', async () => {
		const validate = (v: string) =>
			/^pmt_(live|test)_/.test(v)
				? null
				: 'pmt_live_ か pmt_test_ で始まる値です'
		const el = await render(<Controlled id='token' validate={validate} />)
		const input = el.querySelector('input') as HTMLInputElement
		await type(input, 'abc')
		expect(el.querySelector('[role="alert"]')).toBeNull()
		expect(input.validity.valid).toBe(false)
		await act(async () => {
			input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
		})
		const alert = el.querySelector('[role="alert"]')
		expect(alert?.textContent).toBe('pmt_live_ か pmt_test_ で始まる値です')
		expect(input.getAttribute('aria-invalid')).toBe('true')
		expect(input.getAttribute('aria-describedby')).toBe(alert?.id)
		await type(input, 'pmt_test_abc')
		expect(el.querySelector('[role="alert"]')).toBeNull()
		expect(input.validity.valid).toBe(true)
	})

	it('保存済みなら値を入れず、手がかりと「置き換える」だけを出す', async () => {
		const el = await render(<Controlled savedHint='1a2b' />)
		expect(el.querySelector('input')).toBeNull()
		expect(el.querySelector('output')?.textContent).toBe(
			'保存済み（末尾 1a2b）',
		)
		await click(button(el, '置き換える'))
		const input = el.querySelector('input') as HTMLInputElement
		expect(input.value).toBe('')
		expect(document.activeElement).toBe(input)
		await type(input, 'pmt_live_new')
		await click(button(el, 'やめる'))
		expect(el.querySelector('input')).toBeNull()
		await click(button(el, '置き換える'))
		expect((el.querySelector('input') as HTMLInputElement).value).toBe('')
	})

	it('replacing を渡すと、開け閉めは呼ぶ側が決める', async () => {
		const onReplacingChange = vi.fn()
		const el = await render(
			<Controlled
				savedHint='1a2b'
				replacing
				onReplacingChange={onReplacingChange}
			/>,
		)
		expect(el.querySelector('input')).not.toBeNull()
		await click(button(el, 'やめる'))
		expect(onReplacingChange).toHaveBeenCalledWith(false)
		expect(el.querySelector('input')).not.toBeNull()
	})

	it('Field の中では、ラベル・説明・誤りに結ばれる', async () => {
		const el = await render(
			<Field
				label='アクセストークン'
				description='貼り付けてください'
				error='使えません'
			>
				<Controlled />
			</Field>,
		)
		const input = el.querySelector('input') as HTMLInputElement
		const label = el.querySelector('label')
		expect(label?.htmlFor).toBe(input.id)
		expect(input.getAttribute('aria-invalid')).toBe('true')
		const note = el.querySelector('[data-slot=field-note] p')
		expect(input.getAttribute('aria-describedby')).toContain(note?.id)
	})

	it('ref は欄（input）を指す', async () => {
		const ref = createRef<HTMLInputElement>()
		const el = await render(
			<SecretInput ref={ref} value='' onValueChange={() => {}} />,
		)
		expect(ref.current).toBe(el.querySelector('input'))
	})
})
