<form class="space-y-4" @if ($managed ?? false) x-on:submit.prevent="createEnvironment($el)" @else wire:submit="submit" @endif>
    @if ($managed ?? false)
        <x-forms.input placeholder="staging" name="name" label="Name" aria-label="Name" maxlength="80" required />
        <p data-confirm-error role="alert" class="text-sm text-error" hidden></p>
    @else
        <x-forms.input placeholder="staging" id="name" label="Name" required />
    @endif

    <footer
        class="flex justify-end border-t border-neutral-200 pt-4 dark:border-white/[0.08]">
        <x-forms.button type="submit"
            defaultClass="button button-highlighted">
            Create environment
        </x-forms.button>
    </footer>
</form>
