Feature: Replay a decision from the same boundary
  Scenario: A planned dodge escapes Bastion
    Given the recorded run against Bastion at seed seven
    When the pilot branches before the first sidestep at tick 108
    Then holding still is struck by dart 14 at tick 147
    And stopping after the first sidestep is struck by dart 29 at tick 190
    And following the controls survives all 720 ticks
