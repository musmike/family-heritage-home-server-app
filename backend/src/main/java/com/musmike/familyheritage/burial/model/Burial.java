package com.musmike.familyheritage.burial.model;

import com.musmike.familyheritage.event.model.Event;
import com.musmike.familyheritage.person.model.Person;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "burials")
@Getter
@Setter
@NoArgsConstructor
public class Burial {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "grave_id", nullable = false)
    private Grave grave;

    @ManyToOne
    @JoinColumn(name = "person_id", nullable = false)
    private Person person;

    @OneToOne
    @JoinColumn(name = "burial_event_id")
    private Event burialEvent;

    @Column(name = "is_current")
    private Boolean isCurrent = true;

    @Column(name = "place_description", length = 500)
    private String placeDescription;
}
