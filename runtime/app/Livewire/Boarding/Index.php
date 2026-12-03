<?php

namespace App\Livewire\Boarding;

use Livewire\Component;

class Index extends Component
{
    public function mount()
    {
        if (! in_array(request()->query('step'), ['openstead-deploy', 'openstead-service', 'openstead-workspace', 'openstead-agent'], true)) {
            return redirect()->route('dashboard');
        }
    }

    public function render()
    {
        return view('livewire.boarding.index');
    }
}
