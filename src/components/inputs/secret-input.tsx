'use client'

import { Eye, EyeOff, KeyRound } from 'lucide-react'
import * as React from 'react'

import { cn } from '../../lib/utils'
import { Button } from '../basics/button'
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from './input-group'

/*
 * API トークン・API キー・Webhook の秘密の値など、管理者が 1 回だけ貼り付ける値の欄。
 *
 * <Field label='アクセストークン' description='…'>
 *   <SecretInput value={token} onValueChange={setToken} formatHint='pmt_live_' />
 * </Field>
 *
 * - 初めは伏せ字。目のボタンで見せる・隠すを切り替える。値が空になると、また伏せ字に戻る。
 * - ブラウザとパスワード管理ソフトに覚えさせない・入れさせない（allowPasswordManager で許せる）。
 * - 保存済みの値は欄に入れない。savedHint を渡すと「保存済み（末尾 1a2b）」と
 *   「置き換える」だけを出し、押すと空の欄が開く。
 * - 貼り付けで付いてくる前後の空白と改行は取り除いてから onValueChange に渡す。
 * - 値は欄の中だけに置く（value 属性にも書かない。DOM を書き出しても値は出ない）。
 * - 送ったあとに値を消すのは呼ぶ側。うまく保存できたら value を '' に戻す。
 */

export interface SecretInputLabels {
	/** 値を見せるボタンの名前。 */
	show: string
	/** 値を隠すボタンの名前。 */
	hide: string
	/** 保存済みのときに出す文。末尾の文字を受け取る。 */
	saved: (hint: string) => string
	/** 保存済みの値を置き換えるボタン。 */
	replace: string
	/** 置き換えをやめるボタン。 */
	cancel: string
}

const DEFAULT_LABELS: SecretInputLabels = {
	show: '値を表示する',
	hide: '値を隠す',
	saved: hint => `保存済み（末尾 ${hint}）`,
	replace: '置き換える',
	cancel: 'やめる',
}

/** 貼り付けで付いてくる改行と、前後の空白を取り除く。 */
export function normalizeSecret(value: string): string {
	return value.replace(/[\r\n]+/g, '').trim()
}

export interface SecretInputProps
	extends Omit<
		React.InputHTMLAttributes<HTMLInputElement>,
		| 'value'
		| 'defaultValue'
		| 'onChange'
		| 'type'
		| 'autoComplete'
		| 'autoCorrect'
		| 'autoCapitalize'
		| 'spellCheck'
		| 'children'
	> {
	/** 今の値。保存済みの値は入れない（入れるのは、いま貼り付けた値だけ）。 */
	value: string
	/** 値が変わったとき。前後の空白と改行を取り除いた値を受け取る。 */
	onValueChange: (value: string) => void
	/**
	 * 保存済みの値の末尾など、見せてよい手がかり。渡すと、置き換えるまで欄を出さず
	 * 「保存済み（末尾 …）」と「置き換える」を出す。
	 */
	savedHint?: string
	/** 置き換えの欄を開いているか。省くと、この部品が覚える（savedHint が変わると閉じる）。 */
	replacing?: boolean
	/** 「置き換える」「やめる」を押したとき。 */
	onReplacingChange?: (replacing: boolean) => void
	/** 値の頭の形（例 `pmt_live_`）。placeholder を渡さなければ `pmt_live_…` と出す。 */
	formatHint?: string
	/**
	 * 形の確かめ。誤りなら文を返す。欄を離れたあとに出し、直るまでフォームを送れなくする。
	 * 空の欄は確かめない（空かどうかは required で決める）。
	 */
	validate?: (value: string) => string | null | undefined
	/** 欄の外から渡す誤り。出すと aria-invalid を付ける。 */
	error?: string
	/**
	 * true にすると、パスワード管理ソフト（1Password など）が欄を扱えるようにする。
	 * トークンを 1Password に預けている人のため。既定は false（扱わせない）。
	 */
	allowPasswordManager?: boolean
	/** ボタンや文の言葉を変える。 */
	labels?: Partial<SecretInputLabels>
	/** 欄と並びを包む箱の className。className は欄（input）に付く。 */
	containerClassName?: string
}

const PASSWORD_MANAGER_IGNORE = {
	'data-1p-ignore': 'true',
	'data-lpignore': 'true',
	'data-bwignore': 'true',
	'data-form-type': 'other',
} as const

const SecretInput = React.forwardRef<HTMLInputElement, SecretInputProps>(
	(
		{
			value,
			onValueChange,
			savedHint,
			replacing: replacingProp,
			onReplacingChange,
			formatHint,
			validate,
			error,
			allowPasswordManager = false,
			labels: labelsProp,
			containerClassName,
			className,
			id: idProp,
			placeholder,
			disabled,
			onBlur,
			'aria-describedby': describedByProp,
			'aria-invalid': invalidProp,
			...props
		},
		forwardedRef,
	) => {
		const labels = { ...DEFAULT_LABELS, ...labelsProp }
		const generated = React.useId()
		const id = idProp ?? `${generated}-secret`
		const inputRef = React.useRef<HTMLInputElement | null>(null)
		const [visible, setVisible] = React.useState(false)
		const [touched, setTouched] = React.useState(false)
		const [replacingState, setReplacingState] = React.useState(false)
		const replacing = replacingProp ?? replacingState
		const hasSaved = Boolean(savedHint)
		const showInput = !hasSaved || replacing
		const focusOnOpen = React.useRef(false)

		// 保存し直して手がかりが変わったら、置き換えの欄を閉じる
		const lastHint = React.useRef(savedHint)
		React.useEffect(() => {
			if (lastHint.current === savedHint) return
			lastHint.current = savedHint
			setReplacingState(false)
		}, [savedHint])

		// 値は DOM の value 属性に書かず、欄の中身（プロパティ）だけに入れる
		React.useLayoutEffect(() => {
			const input = inputRef.current
			if (input && input.value !== value) input.value = value
		})

		// 値が消えたら（送り終えたあとなど）、伏せ字に戻し、誤りも出さない
		React.useEffect(() => {
			if (value === '') {
				setVisible(false)
				setTouched(false)
			}
		}, [value])

		const formatError =
			value && validate ? validate(value) || undefined : undefined
		React.useLayoutEffect(() => {
			inputRef.current?.setCustomValidity(formatError ?? '')
		}, [formatError, showInput])

		React.useEffect(() => {
			if (showInput && focusOnOpen.current) {
				focusOnOpen.current = false
				inputRef.current?.focus()
			}
		}, [showInput])

		const setReplacing = (next: boolean) => {
			if (replacingProp === undefined) setReplacingState(next)
			onReplacingChange?.(next)
		}

		const setRefs = React.useCallback(
			(node: HTMLInputElement | null) => {
				inputRef.current = node
				if (typeof forwardedRef === 'function') forwardedRef(node)
				else if (forwardedRef) forwardedRef.current = node
			},
			[forwardedRef],
		)

		const shownError = error ?? (touched ? formatError : undefined)
		const errorId = shownError ? `${id}-error` : undefined
		const describedBy =
			[describedByProp, errorId].filter(Boolean).join(' ') || undefined
		const invalid =
			Boolean(shownError) || invalidProp === true || invalidProp === 'true'

		if (!showInput) {
			return (
				<div
					data-slot='secret-input'
					data-state='saved'
					className={cn('flex min-w-0 items-center gap-2', containerClassName)}
				>
					<output
						id={id}
						aria-describedby={describedBy}
						className='flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-input bg-surface px-2 text-sm text-muted-foreground'
					>
						<KeyRound aria-hidden='true' className='size-3.5 shrink-0' />
						<span className='truncate'>{labels.saved(savedHint ?? '')}</span>
					</output>
					<Button
						type='button'
						variant='secondary'
						size='sm'
						disabled={disabled}
						onClick={() => {
							focusOnOpen.current = true
							setReplacing(true)
						}}
					>
						{labels.replace}
					</Button>
				</div>
			)
		}

		return (
			<div
				data-slot='secret-input'
				data-state={hasSaved ? 'replacing' : 'empty'}
				className={cn('flex min-w-0 flex-col', containerClassName)}
			>
				<div className='flex min-w-0 items-center gap-2'>
					<InputGroup>
						<InputGroupInput
							{...props}
							{...(allowPasswordManager ? {} : PASSWORD_MANAGER_IGNORE)}
							ref={setRefs}
							id={id}
							type={visible ? 'text' : 'password'}
							autoComplete='off'
							autoCorrect='off'
							autoCapitalize='off'
							spellCheck={false}
							disabled={disabled}
							placeholder={
								placeholder ?? (formatHint ? `${formatHint}…` : undefined)
							}
							aria-invalid={invalid || undefined}
							aria-describedby={describedBy}
							className={cn('font-mono', className)}
							onChange={event => {
								const next = normalizeSecret(event.currentTarget.value)
								// 取り除いた分を欄にも反映する（親が同じ値を返すと再描画されないため）
								if (event.currentTarget.value !== next)
									event.currentTarget.value = next
								onValueChange(next)
							}}
							onBlur={event => {
								if (event.currentTarget.value) setTouched(true)
								onBlur?.(event)
							}}
						/>
						<InputGroupAddon align='inline-end'>
							<InputGroupButton
								size='icon-xs'
								aria-label={visible ? labels.hide : labels.show}
								aria-pressed={visible}
								aria-controls={id}
								disabled={disabled}
								onClick={() => setVisible(current => !current)}
							>
								{visible ? <EyeOff /> : <Eye />}
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
					{hasSaved ? (
						<Button
							type='button'
							variant='ghost'
							size='sm'
							disabled={disabled}
							onClick={() => {
								onValueChange('')
								setReplacing(false)
							}}
						>
							{labels.cancel}
						</Button>
					) : null}
				</div>
				{shownError && errorId ? (
					<p
						id={errorId}
						role='alert'
						className='mt-1 text-xs text-destructive'
					>
						{shownError}
					</p>
				) : null}
			</div>
		)
	},
)
SecretInput.displayName = 'SecretInput'

export { SecretInput }
