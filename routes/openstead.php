<?php

use App\Openstead\ConsoleController;
use Illuminate\Support\Facades\Route;

Route::get('/', [ConsoleController::class, 'dashboard'])->name('dashboard');
Route::prefix('openstead')->name('openstead.')->group(function () {
    Route::get('login', [ConsoleController::class, 'login'])->name('login');
    Route::post('login', [ConsoleController::class, 'signIn']);
    Route::post('logout', [ConsoleController::class, 'signOut'])->name('logout');
    Route::get('project/{project}', [ConsoleController::class, 'project'])->whereUuid('project')->name('project');
    Route::post('project', [ConsoleController::class, 'createProject'])->name('create-project');
    Route::get('project/{project}/new', [ConsoleController::class, 'newResource'])->whereUuid('project')->name('new');
    Route::post('project/{project}/new', [ConsoleController::class, 'createResource'])->whereUuid('project');
    Route::post('service/{service}/credentials', [ConsoleController::class, 'credentials'])->whereUuid('service')->name('credentials');
    Route::get('service/{service}/{section?}', [ConsoleController::class, 'service'])->whereUuid('service')->name('service');
    Route::post('action/{operation}', [ConsoleController::class, 'action'])->name('action');
});
