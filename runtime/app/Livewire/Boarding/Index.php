<?php

namespace App\Livewire\Boarding;

use Livewire\Component;

class Index extends Component
{
    public function mount()
    {
        if (request()->query('step') !== 'openstead-deploy') {
            return redirect()->route('dashboard');
        }
    }

    public function render()
    {
        return view('livewire.boarding.index');
    }
}
