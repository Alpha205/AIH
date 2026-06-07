"""Seed script to populate the database with demo data for a rich dashboard experience."""

import asyncio
import uuid
from datetime import datetime, timezone, timedelta
import random
from app.models.project import Project
from app.core.database import AsyncSessionLocal, engine, Base
from app.core.security import get_password_hash
from app.models.employee import Employee, Role
from app.models.contribution import (
    Contribution,
    ContributionCategory,
    ContributionSource,
    ContributionStatus,
)
from app.models.certification import Certification
from app.models.approval import Approval, ApprovalStatus
from app.models.appraisal_summary import AppraisalSummary, SummaryStatus


async def seed():
    # Recreate tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        # ─── MANAGERS ───
        manager1_id = str(uuid.uuid4())
        manager2_id = str(uuid.uuid4())
        hr_id = str(uuid.uuid4())
        admin_id = str(uuid.uuid4())

        managers = [
            Employee(
                id=admin_id,
                email="admin@pravaltech.com",
                full_name="System Admin",
                department="IT",
                designation="Platform Administrator",
                role=Role.ADMIN,
                hashed_password=get_password_hash("admin123"),
                is_active=True,
            ),
            Employee(
                id=manager2_id,
                email="abhinay.a@pravaltech.com",
                full_name="Abhinay Annangi",
                department="Engineering",
                designation="Engineering Manager",
                role=Role.MANAGER,
                hashed_password=get_password_hash("demo123"),
                jira_account_id="abhinay-jira-002",
                is_active=True,
            ),
            Employee(
                id=manager1_id,
                email="gaurav.ranjan@pravaltech.com",
                full_name="Gaurav Ranjan",
                department="Engineering",
                designation="Tech Lead",
                role=Role.MANAGER,
                manager_id=manager2_id,  # Gaurav reports to Abhinay
                hashed_password=get_password_hash("demo123"),
                jira_account_id="gaurav-jira-001",
                is_active=True,
            ),
            Employee(
                id=hr_id,
                email="priya.s@pravaltech.com",
                full_name="Priya Sharma",
                department="Human Resources",
                designation="HR Manager",
                role=Role.HR,
                hashed_password=get_password_hash("demo123"),
                is_active=True,
            ),
        ]
        for m in managers:
            db.add(m)

        # ─── EMPLOYEES ───
        employees_data = [
            ("Hema Kumar", "Senior Software Engineer", "Engineering", manager1_id),
            ("Gagarin", "Software Engineer", "Engineering", manager1_id),
            ("Rishabh Gupta", "Software Engineer", "Engineering", manager1_id),
            ("Sneha Patel", "Associate Software Engineer", "Engineering", manager2_id),
            ("Arjun Reddy", "Lead Software Engineer", "Engineering", manager2_id),
            ("Meera Iyer", "Software Engineer", "Analytics", manager2_id),
            ("Rahul Verma", "Associate Software Engineer", "Quality Assurance", manager1_id),
            ("Ananya Singh", "Associate Software Engineer", "Design", manager2_id),
        ]

        employee_ids = []
        for name, designation, dept, mgr_id in employees_data:
            emp_id = str(uuid.uuid4())
            employee_ids.append(emp_id)
            # Email format: firstname.lastinitial@pravaltech.com
            parts = name.lower().split()
            if len(parts) > 1:
                email = f"{parts[0]}.{parts[1][0]}@pravaltech.com"
            else:
                email = f"{parts[0]}@pravaltech.com"
            db.add(
                Employee(
                    id=emp_id,
                    email=email,
                    full_name=name,
                    department=dept,
                    designation=designation,
                    manager_id=mgr_id,
                    role=Role.EMPLOYEE,
                    hashed_password=get_password_hash("demo123"),
                    jira_account_id=f"{name.lower().split()[0]}-jira",
                    is_active=True,
                )
            )

        # ─── CONTRIBUTIONS ───
        # Generate contributions across 12 months for a realistic timeline
        categories = list(ContributionCategory)
        sources = [
            ContributionSource.JIRA,
            ContributionSource.JIRA,
            ContributionSource.JIRA,
            ContributionSource.MANUAL,
            ContributionSource.MANUAL,
            ContributionSource.EMAIL,
            ContributionSource.APPRECIATION,
        ]

        contribution_titles = {
            ContributionCategory.PROJECT_DELIVERY: [
                "Delivered Appraisal Hub MVP frontend",
                "Implemented REST API for contribution tracking",
                "Built real-time notification system",
                "Deployed microservices to Azure AKS",
                "Completed payment gateway integration",
                "Developed employee onboarding module",
                "Shipped analytics dashboard v2",
                "Implemented SSO authentication flow",
                "Built automated report generation engine",
                "Delivered customer feedback portal",
            ],
            ContributionCategory.BUG_FIX: [
                "Fixed critical auth token expiry issue",
                "Resolved database connection pool leak",
                "Fixed race condition in approval workflow",
                "Patched XSS vulnerability in forms",
                "Fixed timezone handling in reports",
                "Resolved memory leak in WebSocket handler",
                "Fixed pagination offset error in API",
            ],
            ContributionCategory.CODE_REVIEW: [
                "Reviewed 15 PRs for team quality standards",
                "Code review for Jira integration module",
                "Reviewed security patches for auth service",
                "PR review for database migration scripts",
                "Reviewed frontend accessibility improvements",
            ],
            ContributionCategory.MENTORING: [
                "Mentored 2 junior developers on React patterns",
                "Conducted Python best practices workshop",
                "Onboarded new team member on architecture",
                "Paired programming sessions for CI/CD setup",
                "Guided intern on API design principles",
            ],
            ContributionCategory.INNOVATION: [
                "Proposed AI-driven code review automation",
                "Built internal CLI tool for deployment",
                "Created automated testing framework POC",
                "Developed Slack bot for standup reminders",
                "Prototyped voice-based task creation",
            ],
            ContributionCategory.PROCESS_IMPROVEMENT: [
                "Reduced CI/CD pipeline time by 40%",
                "Standardized API error response format",
                "Implemented automated code formatting",
                "Created deployment runbook documentation",
                "Optimized database queries reducing load by 60%",
            ],
            ContributionCategory.DOCUMENTATION: [
                "Wrote API documentation for 20+ endpoints",
                "Created architecture decision records",
                "Documented deployment procedures",
                "Updated onboarding guide for new hires",
                "Published internal tech blog on microservices",
            ],
            ContributionCategory.LEADERSHIP: [
                "Led sprint planning for 3 consecutive sprints",
                "Organized team hackathon event",
                "Presented quarterly tech review to leadership",
                "Coordinated cross-team dependency resolution",
                "Drove adoption of new testing strategy",
            ],
            ContributionCategory.CLIENT_ENGAGEMENT: [
                "Conducted product demo for client stakeholders",
                "Gathered requirements from 5 client sessions",
                "Resolved critical production issue for client",
                "Presented technical roadmap to client CTO",
                "Led client UAT sessions successfully",
            ],
            ContributionCategory.CERTIFICATION: [
                "Completed AWS Solutions Architect certification",
                "Achieved Azure DevOps Expert certification",
                "Earned Kubernetes Administrator (CKA) certification",
                "Passed Google Cloud Professional Data Engineer exam",
                "Obtained Terraform Associate certification",
            ],
            ContributionCategory.COE: [
                "Contributed to Center of Excellence best practices guide",
                "Presented at internal COE knowledge sharing session",
                "Developed reusable component library for COE",
                "Created coding standards document for COE adoption",
                "Led COE initiative on microservices architecture patterns",
            ],
            ContributionCategory.HACKATHON: [
                "Won first place in quarterly internal hackathon",
                "Developed AI chatbot prototype during hackathon",
                "Built automated testing tool in 24-hour hackathon",
                "Participated in cross-team innovation hackathon",
                "Created DevOps dashboard prototype at hackathon",
            ],
            ContributionCategory.TRAINING_CONDUCTED: [
                "Conducted React advanced patterns workshop for team",
                "Led Python best practices training session",
                "Delivered AWS services overview training to juniors",
                "Ran Docker and Kubernetes hands-on workshop",
                "Hosted API design principles training for new joiners",
            ],
            ContributionCategory.VOLUNTEER_ACTIVITY: [
                "Volunteered for campus recruitment drive",
                "Organized CSR coding workshop for students",
                "Participated in community teaching program",
                "Mentored students in college outreach program",
                "Led team volunteering at local tech meetup",
            ],
            ContributionCategory.EVENT: [
                "Organized quarterly team offsite event",
                "Coordinated annual tech conference participation",
                "Arranged knowledge sharing brown bag sessions",
                "Planned and executed team building workshop",
                "Organized department-wide innovation day",
            ],
            ContributionCategory.AWARD: [
                "Received Star Performer of the Quarter award",
                "Won Best Innovation Award for automation tool",
                "Recognized with Client Excellence Award",
                "Received Peer Recognition Award for collaboration",
                "Awarded Team Player of the Month",
            ],
            ContributionCategory.CLIENT_APPRECIATION: [
                "Received appreciation email from client CTO",
                "Client recognized timely delivery of critical module",
                "Got positive feedback from client during UAT review",
                "Client commended exceptional production support",
                "Received client appreciation for proactive communication",
            ],
            ContributionCategory.PEER_APPRECIATION: [
                "Received peer appreciation for helping with deployment",
                "Recognized by team for outstanding code review feedback",
                "Peer nominated for knowledge sharing contributions",
                "Appreciated by colleague for pair programming support",
                "Received kudos from cross-team for API integration help",
            ],
            ContributionCategory.OTHER: [
                "Participated in campus recruitment drive",
                "Organized team building activity",
                "Contributed to open source library",
                "Attended external tech conference",
                "Participated in internal audit preparation",
            ],
        }

        all_contributions = []
        now = datetime.now(timezone.utc)

        # Generate ~150 contributions spread across employees and months
        for emp_idx, emp_id in enumerate(employee_ids):
            # Each employee gets 12-20 contributions
            num_contributions = random.randint(12, 20)
            for _ in range(num_contributions):
                category = random.choice(categories)
                titles = contribution_titles[category]
                title = random.choice(titles)
                source = random.choice(sources)

                # Spread across last 12 months
                days_ago = random.randint(1, 365)
                contrib_date = now - timedelta(days=days_ago)

                # Most contributions are approved, some pending
                status_weights = [
                    (ContributionStatus.APPROVED, 0.65),
                    (ContributionStatus.PENDING, 0.25),
                    (ContributionStatus.NEEDS_REVIEW, 0.05),
                    (ContributionStatus.REJECTED, 0.05),
                ]
                status = random.choices(
                    [s[0] for s in status_weights],
                    weights=[s[1] for s in status_weights],
                )[0]

                impact = round(random.uniform(3.0, 9.5), 1) if random.random() > 0.3 else None

                source_ref = None
                if source == ContributionSource.JIRA:
                    source_ref = f"PRV-{random.randint(100, 999)}"

                contrib = Contribution(
                    id=str(uuid.uuid4()),
                    employee_id=emp_id,
                    title=title,
                    description=f"Detailed description for: {title}. This contribution demonstrates strong technical skills and team collaboration.",
                    category=category,
                    source=source,
                    source_reference=source_ref,
                    status=status,
                    impact_score=impact,
                    contribution_date=contrib_date,
                    created_at=contrib_date + timedelta(hours=random.randint(1, 48)),
                    updated_at=contrib_date + timedelta(hours=random.randint(49, 96)),
                )
                db.add(contrib)
                all_contributions.append(contrib)

        # Also add contributions for managers
        for mgr_id in [manager1_id, manager2_id]:
            for _ in range(8):
                category = random.choice(
                    [ContributionCategory.LEADERSHIP, ContributionCategory.MENTORING, ContributionCategory.PROJECT_DELIVERY]
                )
                titles = contribution_titles[category]
                days_ago = random.randint(1, 365)
                contrib_date = now - timedelta(days=days_ago)
                db.add(
                    Contribution(
                        id=str(uuid.uuid4()),
                        employee_id=mgr_id,
                        title=random.choice(titles),
                        description="Manager-level contribution demonstrating leadership and technical guidance.",
                        category=category,
                        source=ContributionSource.MANUAL,
                        status=ContributionStatus.APPROVED,
                        impact_score=round(random.uniform(7.0, 9.8), 1),
                        contribution_date=contrib_date,
                        created_at=contrib_date,
                        updated_at=contrib_date,
                    )
                )

        # ─── CERTIFICATIONS ───
        certifications_data = [
            ("AWS Solutions Architect - Associate", "Amazon Web Services"),
            ("Azure Fundamentals AZ-900", "Microsoft"),
            ("Certified Kubernetes Administrator", "CNCF"),
            ("Google Cloud Professional Data Engineer", "Google"),
            ("Certified Scrum Master", "Scrum Alliance"),
            ("Python Professional Certificate", "Python Institute"),
            ("React Developer Certification", "Meta"),
            ("Terraform Associate", "HashiCorp"),
            ("MongoDB Developer Associate", "MongoDB"),
            ("Docker Certified Associate", "Docker Inc"),
            ("PMP Project Management", "PMI"),
            ("Certified Ethical Hacker", "EC-Council"),
        ]

        for emp_id in employee_ids:
            # Each employee gets 1-3 certifications
            num_certs = random.randint(1, 3)
            chosen = random.sample(certifications_data, num_certs)
            for cert_name, org in chosen:
                issue_date = (now - timedelta(days=random.randint(30, 300))).date()
                db.add(
                    Certification(
                        id=str(uuid.uuid4()),
                        employee_id=emp_id,
                        name=cert_name,
                        issuing_organization=org,
                        credential_id=f"CERT-{random.randint(10000, 99999)}",
                        credential_url=f"https://verify.example.com/{uuid.uuid4().hex[:8]}",
                        issue_date=issue_date,
                        expiry_date=issue_date.replace(year=issue_date.year + 3),
                        is_verified=random.random() > 0.2,
                    )
                )

        # ─── APPRAISAL SUMMARIES (pre-generated for demo) ───
        for emp_id in employee_ids[:4]:  # First 4 employees have summaries
            db.add(
                AppraisalSummary(
                    id=str(uuid.uuid4()),
                    employee_id=emp_id,
                    appraisal_period="2025-2026",
                    ai_generated_summary="This employee has demonstrated exceptional performance throughout the appraisal period. Their contributions span multiple critical projects including the Appraisal Intelligence Hub, payment gateway integration, and infrastructure optimization. They consistently delivered high-quality work ahead of schedule while maintaining excellent collaboration with cross-functional teams.\n\nNotable achievements include reducing deployment times by 40%, mentoring junior team members, and driving innovation through their AI-powered automation proposals. Their technical expertise combined with strong communication skills makes them a valuable asset to the team.",
                    strengths='["Strong technical problem-solving skills with consistent delivery of complex features","Excellent team collaboration and mentoring capabilities","Proactive approach to process improvement and automation","Clear and effective communication with stakeholders","Adaptability to new technologies and frameworks"]',
                    areas_of_improvement='["Could take more ownership of cross-team initiatives","Opportunity to contribute more to architectural decisions","Consider presenting at external tech conferences for visibility"]',
                    skill_recommendations='["Advanced System Design and Architecture patterns","Cloud Security Certification (AWS/Azure)","Leadership and People Management training","Public speaking and tech evangelism","Machine Learning fundamentals for AI-driven features"]',
                    overall_rating=random.choice([4, 5]),
                    status=random.choice([SummaryStatus.GENERATED, SummaryStatus.MANAGER_REVIEWED]),
                    generated_at=now - timedelta(days=random.randint(1, 30)),
                )
            )

        await db.commit()

        # ─── PROJECTS ───
        from app.models.project import Project, ProjectMember

        project1 = Project(
            id=str(uuid.uuid4()),
            name="Project Alpha",
            description="Core platform development project",
            is_active=True,
            created_by=manager2_id,
        )
        project2 = Project(
            id=str(uuid.uuid4()),
            name="Project Beta",
            description="Mobile app development",
            is_active=True,
            created_by=manager2_id,
        )
        project3 = Project(
            id=str(uuid.uuid4()),
            name="ABC",
            description="Client engagement project",
            is_active=True,
            created_by=manager1_id,
        )
        db.add(project1)
        db.add(project2)
        db.add(project3)
        await db.flush()

        # Add members to projects
        # Alpha: Abhinay (PM) + first 4 employees
        db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project1.id, employee_id=manager2_id, is_project_manager=True))
        for eid in employee_ids[:4]:
            db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project1.id, employee_id=eid, is_project_manager=False))

        # Beta: Abhinay (PM) + first 2 employees
        db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project2.id, employee_id=manager2_id, is_project_manager=True))
        for eid in employee_ids[:2]:
            db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project2.id, employee_id=eid, is_project_manager=False))

        # ABC: Gaurav (PM) + Abhinay + first employee
        db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project3.id, employee_id=manager1_id, is_project_manager=True))
        db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project3.id, employee_id=manager2_id, is_project_manager=False))
        db.add(ProjectMember(id=str(uuid.uuid4()), project_id=project3.id, employee_id=employee_ids[0], is_project_manager=False))

        await db.commit()

        print("✅ Seed data created successfully!")
        print(f"   - 1 admin + 3 managers/HR")
        print(f"   - 8 employees")
        print(f"   - ~{len(all_contributions) + 16} contributions")
        print(f"   - Certifications for all employees")
        print(f"   - 4 pre-generated appraisal summaries")
        print(f"   - 3 projects (Alpha, Beta, ABC)")
        print(f"\n   Admin: admin@pravaltech.com / admin123")
        print(f"   Login: firstname.lastinitial@pravaltech.com / demo123")
        print(f"   Manager: gaurav.ranjan@pravaltech.com / demo123")
        print(f"   HR: priya.s@pravaltech.com / demo123")


if __name__ == "__main__":
    asyncio.run(seed())
